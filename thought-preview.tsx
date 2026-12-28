import { type FacetSelf, type SessionId, withAbortSignal } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import {
  type AssistantMessage,
  type ConversationView,
  type LiveState,
  pageHold,
  useAction,
  useHeld,
} from "@earendil-works/pi-roam/v1/web";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const NONE = [] as const;
const THOUGHT = "[data-transcript-thought]";
const HOST = '[class*="ticker-module_detailContent__"] > div';
const VIEWPORT = '[class*="ticker-module_detailViewport__"]';
const OPEN_MARKERS = /\*\*|__|~~|`+/g;

type ThoughtTarget = {
  key: number;
  target: HTMLElement;
  host: HTMLElement;
  viewport: HTMLElement | null;
  session: SessionId;
  conversation: ConversationKey;
};

type ThoughtBlock = {
  key: string;
  heading?: string;
  body: string;
};

function cleanPlain(line: string): string {
  return line
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/~~([^~]+)~~/g, "$1")
    .replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, "$1$2")
    .replace(OPEN_MARKERS, "")
    .trim();
}

function matchHeading(line: string, isLastNonEmpty: boolean): { heading: string } | "pending" | undefined {
  const trimmed = line.trim();
  const atx = /^#{1,6}\s+(.+?)\s*$/.exec(trimmed);
  if (atx) {
    const heading = cleanPlain(atx[1]!);
    return heading ? { heading } : "pending";
  }
  const bold = /^\*\*(?!\s)(.+?)(?<!\s)\*\*\s*$/.exec(trimmed);
  if (bold && !bold[1]!.includes("**")) {
    const heading = cleanPlain(bold[1]!);
    return heading ? { heading } : "pending";
  }
  if (isLastNonEmpty) {
    const open = /^\*\*([^*]*)$/.exec(trimmed);
    if (open) {
      const heading = cleanPlain(open[1]!);
      return heading ? { heading } : "pending";
    }
  }
  return undefined;
}

function parsePartBlocks(raw: string): Array<{ index: number; heading?: string; bodyLines: string[] }> {
  const lines = raw.split("\n");
  let lastNonEmpty = -1;
  for (let i = lines.length - 1; i >= 0; i--) {
    if (lines[i]!.trim() !== "") {
      lastNonEmpty = i;
      break;
    }
  }
  const blocks: Array<{ index: number; heading?: string; bodyLines: string[] }> = [];
  let current: { index: number; heading?: string; bodyLines: string[] } | undefined;
  for (let i = 0; i <= lastNonEmpty; i++) {
    const line = lines[i]!;
    if (line.trim() === "") continue;
    const match = matchHeading(line, i === lastNonEmpty);
    if (match === "pending") continue;
    if (match) {
      current = { index: blocks.length, heading: match.heading, bodyLines: [] };
      blocks.push(current);
      continue;
    }
    const plain = cleanPlain(line);
    if (!plain) continue;
    if (!current) {
      current = { index: blocks.length, bodyLines: [] };
      blocks.push(current);
    }
    current.bodyLines.push(plain);
  }
  return blocks;
}

function latestThoughtBlock(parts: readonly string[]): ThoughtBlock | undefined {
  for (let p = parts.length - 1; p >= 0; p--) {
    const blocks = parsePartBlocks(parts[p]!);
    for (let b = blocks.length - 1; b >= 0; b--) {
      const block = blocks[b]!;
      const body = block.bodyLines.join("\n");
      if (block.heading || body) {
        return {
          key: `${p}:${block.index}`,
          ...(block.heading ? { heading: block.heading } : {}),
          body,
        };
      }
    }
  }
  return undefined;
}

function thinkingPartsOf(message: { content?: unknown } | undefined): string[] {
  if (!message || !Array.isArray(message.content)) return [];
  const parts: string[] = [];
  for (const part of message.content as AssistantMessage["content"]) {
    if (part.type === "thinking" && part.thinking.trim() !== "") parts.push(part.thinking);
  }
  return parts;
}

function rawThinking(view: ConversationView | null | undefined): string[] {
  if (!view) return [];
  const live = view.docs?.["pi.live"] as LiveState | undefined;
  const streaming = live?.generation?.message as AssistantMessage | undefined;
  const streamingParts = thinkingPartsOf(streaming);
  if (streamingParts.length > 0) return streamingParts;
  const entries = view.entries;
  if (entries) {
    for (let i = entries.length - 1; i >= 0; i--) {
      const model = entries[i]?.model?.[0] as { role?: string; content?: unknown } | undefined;
      if (model?.role === "assistant") {
        const committed = thinkingPartsOf(model);
        if (committed.length > 0) return committed;
      }
    }
  }
  return [];
}

function sameBlock(a: ThoughtBlock | undefined, b: ThoughtBlock | undefined): boolean {
  return a?.key === b?.key && a?.heading === b?.heading && a?.body === b?.body;
}

function ThoughtSlot({ item }: { item: ThoughtTarget }) {
  const { session, conversation, target, host, viewport } = item;
  const hold = useHeld(AgentConversation, { session, conversation }, NONE);
  const read = hold.kind === "ready" ? hold.held.can.read : undefined;
  const { overlap } = useAction(read);
  const [block, setBlock] = useState<ThoughtBlock | undefined>();
  const [leaving, setLeaving] = useState<ThoughtBlock | undefined>();
  const pinnedRef = useRef(true);
  const prevKeyRef = useRef<string | undefined>(undefined);
  const leaveTimerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!read) return;
    const abort = new AbortController();
    let frame: number | undefined;
    let latestView: ConversationView | null | undefined;
    let watchHandle: { stop(): Promise<unknown> } | undefined;

    const flush = () => {
      frame = undefined;
      if (abort.signal.aborted) return;
      const next = latestThoughtBlock(rawThinking(latestView));
      setBlock((prev) => {
        if (sameBlock(prev, next)) return prev;
        if (prev && next && prev.key !== next.key) {
          setLeaving(prev);
          if (leaveTimerRef.current !== undefined) window.clearTimeout(leaveTimerRef.current);
          leaveTimerRef.current = window.setTimeout(() => {
            leaveTimerRef.current = undefined;
            setLeaving(undefined);
          }, 280);
        }
        return next;
      });
    };

    const schedule = (value: unknown) => {
      latestView = (value ?? null) as ConversationView | null;
      if (frame === undefined) frame = requestAnimationFrame(flush);
    };

    void overlap((ctx) => read.view.watch(withAbortSignal(abort.signal, ctx))).then((watched) => {
      if (watched.kind !== "done") return;
      const handle = watched.value;
      if (abort.signal.aborted) {
        void handle.stop();
        return;
      }
      watchHandle = handle;
      schedule(handle.value);
      handle.start(async (call) => {
        if (abort.signal.aborted) return;
        if (call.kind === "value") schedule(call.value);
      });
    });

    return () => {
      abort.abort();
      if (frame !== undefined) cancelAnimationFrame(frame);
      if (leaveTimerRef.current !== undefined) {
        window.clearTimeout(leaveTimerRef.current);
        leaveTimerRef.current = undefined;
      }
      void watchHandle?.stop();
    };
  }, [read, overlap]);

  useEffect(() => {
    if (!viewport) return;
    const onScroll = () => {
      const gap = viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop;
      pinnedRef.current = gap <= 4;
    };
    viewport.addEventListener("scroll", onScroll, { passive: true });
    return () => viewport.removeEventListener("scroll", onScroll);
  }, [viewport]);

  useLayoutEffect(() => {
    if (block) target.dataset.mauiThought = "";
    else delete target.dataset.mauiThought;
    return () => {
      delete target.dataset.mauiThought;
    };
  }, [target, Boolean(block)]);

  useLayoutEffect(() => {
    if (!block || !viewport) return;
    if (prevKeyRef.current !== block.key) {
      prevKeyRef.current = block.key;
      pinnedRef.current = true;
      viewport.scrollTop = 0;
      return;
    }
    if (pinnedRef.current) {
      const end = viewport.scrollHeight - viewport.clientHeight;
      if (end > 0) viewport.scrollTop = end;
    }
  }, [block?.key, block?.heading, block?.body, viewport]);

  if (!block || !host.isConnected) return null;
  return createPortal(
    <div data-maui-thought-stack="">
      {leaving ? (
        <div
          key={`out:${leaving.key}`}
          data-maui-thought-body=""
          data-maui-thought-layer="leaving"
          aria-hidden="true"
        >
          {leaving.heading ? <div data-maui-thought-heading="">{leaving.heading}</div> : null}
          {leaving.body ? <div data-maui-thought-text="">{leaving.body}</div> : null}
        </div>
      ) : null}
      <div key={block.key} data-maui-thought-body="" data-maui-thought-layer="entering">
        {block.heading ? <div data-maui-thought-heading="">{block.heading}</div> : null}
        {block.body ? <div data-maui-thought-text="">{block.body}</div> : null}
      </div>
    </div>,
    host,
  );
}

function ThoughtPreview() {
  const [items, setItems] = useState<ThoughtTarget[]>([]);

  useEffect(() => {
    let sequence = 0;
    const tracked = new Map<HTMLElement, ThoughtTarget>();

    function sync() {
      setItems([...tracked.values()]);
    }

    function add(target: HTMLElement) {
      if (tracked.has(target)) return;
      const host = target.querySelector<HTMLElement>(HOST);
      const frame = target.closest<HTMLElement>("[data-coding-session],[data-transcript-session]");
      const session = frame?.dataset.codingSession ?? frame?.dataset.transcriptSession;
      const conversation = target.closest<HTMLElement>("[data-transcript]")?.dataset.transcript;
      if (!host || !session || !conversation || !/^[1-9]\d{0,19}$/.test(conversation)) return;
      tracked.set(target, {
        key: ++sequence,
        target,
        host,
        viewport: target.querySelector<HTMLElement>(VIEWPORT),
        session: session as SessionId,
        conversation: conversation as ConversationKey,
      });
      sync();
    }

    function scan(root: Element) {
      if (root.matches(THOUGHT)) add(root as HTMLElement);
      if (root.childElementCount) root.querySelectorAll<HTMLElement>(THOUGHT).forEach(add);
    }

    const observer = new MutationObserver((records) => {
      let removed = false;
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node instanceof Element) scan(node);
        }
        if (!removed && tracked.size && record.removedNodes.length) removed = true;
      }
      if (removed) {
        let changed = false;
        for (const [el] of tracked) {
          if (!el.isConnected) {
            delete el.dataset.mauiThought;
            tracked.delete(el);
            changed = true;
          }
        }
        if (changed) sync();
      }
    });

    scan(document.body);
    observer.observe(document.body, { subtree: true, childList: true });
    return () => {
      observer.disconnect();
      for (const el of tracked.keys()) delete el.dataset.mauiThought;
      tracked.clear();
    };
  }, []);

  return items.map((item) => <ThoughtSlot key={item.key} item={item} />);
}

export function thoughtPreview(self: FacetSelf) {
  pageHold(self, ThoughtPreview);
}
