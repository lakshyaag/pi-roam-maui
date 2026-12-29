import { type FacetSelf, pathParts, type SessionId, withAbortSignal } from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { Files } from "@earendil-works/pi-roam/v1/files";
import { type ConversationKey, conversationKey, inputMentions } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation, ChatEntry } from "@earendil-works/pi-roam/v1/sessions";
import { type EntryRecord, pageHold, useAction, useHeld } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";
import "./media.module.css";

// Steps and direct image messages already have an authenticated ImageGrid. File
// uploads, on the other hand, are mentions: the feed omits their expansion bytes.
const FILE = "pi.files.file";
const LOOK = `button[data-mention-open="${FILE}"]`;
const targets = new WeakMap<Chip, Chip>();
const localBlobs = new Map<string, Blob>();

export function rememberLocalMedia(session: SessionId, name: string, blob: Blob) {
  if (!name || mediaKind(name) !== "image") return;
  if (localBlobs.size >= 24) {
    const oldest = localBlobs.keys().next().value;
    if (oldest !== undefined) localBlobs.delete(oldest);
  }
  const key = `${session}/${name}`;
  localBlobs.set(key, blob);
  const ref = new WeakRef(blob);
  window.setTimeout(() => {
    if (localBlobs.get(key) === ref.deref()) localBlobs.delete(key);
  }, 120_000);
}
export function mediaKind(path: string) {
  if (/\.(png|jpe?g|webp|gif|avif)$/i.test(path)) return "image";
  if (/\.(mov|mp4|m4v|webm|ogv)$/i.test(path)) return "video";
  return undefined;
}
// A local file remains mounted while its upload becomes a mention. For a
// sent file, the same renderer receives only bytes authorized by Files.
export function paint(button: Chip, source: Blob | string, name: string) {
  const movie = typeof source === "string";
  const src = movie ? source : URL.createObjectURL(source);
  let video: HTMLVideoElement | undefined;
  let dialog: HTMLDialogElement | undefined;
  function open(event: MouseEvent) {
    if (!video || video.error) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    dialog = document.createElement("dialog");
    dialog.dataset.mauiPlayer = "";
    dialog.ariaLabel = name;
    const player = document.createElement("video");
    player.controls = true;
    player.playsInline = true;
    player.src = src;
    const close = document.createElement("button");
    close.textContent = "×";
    close.ariaLabel = "Close video";
    close.onclick = () => dialog?.close();
    const sheet = dialog;
    sheet.onclick = (e) => {
      if (e.target === sheet) sheet.close();
    };
    sheet.onclose = () => {
      player.pause();
      player.removeAttribute("src");
      player.load();
      sheet.remove();
    };
    sheet.append(player, close);
    document.body.append(sheet);
    sheet.showModal();
    void player.play().catch(() => {});
  }
  if (movie) {
    video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      if (video) video.currentTime = Math.min(0.1, video.duration / 2) || 0;
    };
    video.onloadeddata = () => {
      button.dataset.mauiPreview = "video";
    };
    video.onerror = () => {
      delete button.dataset.mauiPreview;
      video?.remove();
    };
    video.src = src;
    button.append(video);
    button.addEventListener("click", open, true);
  } else {
    button.style.setProperty("--maui-preview", `url("${src}")`);
    button.dataset.mauiPreview = "ready";
  }
  return () => {
    dialog?.close();
    button.removeEventListener("click", open, true);
    if (video) {
      video.onloadedmetadata = video.onloadeddata = video.onerror = null;
      video.removeAttribute("src");
      video.load();
      video.remove();
    }
    if (!movie) URL.revokeObjectURL(src);
    button.style.removeProperty("--maui-preview");
    delete button.dataset.mauiPreview;
  };
}
const NONE = [] as const;
type Chip = HTMLButtonElement;
type Row = {
  key: number;
  session: SessionId;
  conversation: ConversationKey;
  entry: EntryRecord["id"];
  queued: boolean;
  message: HTMLElement;
  clear: () => void;
};
type Upload = { chip: Chip; path: string; machine: MachineId };

export function media(self: FacetSelf) {
  pageHold(self, Media);
}

function Media() {
  const [rows, setRows] = useState<Row[]>([]);
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    let sequence = 0;
    const tracked = new Map<HTMLElement, Row>();
    const visible = new Set<Row>();
    const view = new IntersectionObserver((entries) => {
      for (const item of entries) {
        const row = tracked.get(item.target as HTMLElement);
        if (!row) continue;
        if (item.isIntersecting) visible.add(row);
        else visible.delete(row);
      }
      setRows([...visible]);
    });
    const queued = new Map<HTMLElement, () => void>();
    function add(chip: Chip) {
      const message = chip.closest<HTMLElement>("[data-transcript-user]");
      if (!message || !eligible(chip)) return;
      const frame = message.closest<HTMLElement>("[data-coding-session],[data-transcript-session]");
      const session = frame?.dataset.codingSession ?? frame?.dataset.transcriptSession;
      const conversation = message.closest<HTMLElement>("[data-transcript]")?.dataset.transcript;
      const key = message.closest<HTMLElement>("[data-row-key]")?.dataset.rowKey;
      const match = /^(e|q):([1-9]\d*)$/.exec(key ?? "");
      const id = Number(match?.[2]);
      const inbox = match?.[1] === "q";
      const prior = tracked.get(message);
      if (prior) {
        if (prior.entry === id && prior.queued === inbox) return;
        remove(prior);
      }
      if (
        (!inbox && message.hasAttribute("data-pending")) ||
        !session ||
        !conversation ||
        !/^[1-9]\d{0,19}$/.test(conversation) ||
        !Number.isSafeInteger(id)
      ) {
        if (!queued.has(message)) queued.set(message, strip(message, session));
        return;
      }
      const clearQueued = queued.get(message);
      if (clearQueued) {
        clearQueued();
        queued.delete(message);
      }
      const row = {
        key: ++sequence,
        session: session as SessionId,
        conversation: conversation as ConversationKey,
        entry: id as EntryRecord["id"],
        message,
        queued: inbox,
        clear: strip(message, inbox ? session : undefined),
      };
      tracked.set(message, row);
      // Reserve the same box throughout scrolling and decoding. Only observe
      // messages with uploads, never every message in the history window.
      for (const el of chips(message)) el.dataset.mauiPreview = "";
      // The inbox is short-lived; don't wait for an intersection callback
      // before resolving a steering message that may commit on the next turn.
      if (inbox) {
        visible.add(row);
        setRows([...visible]);
      } else view.observe(message);
    }
    function scan(root: Element) {
      if (root.matches(LOOK)) add(root as Chip);
      if (root.childElementCount) root.querySelectorAll<Chip>(LOOK).forEach(add);
    }
    function remove(row: Row) {
      row.clear();
      view.unobserve(row.message);
      tracked.delete(row.message);
      for (const chip of chips(row.message)) delete chip.dataset.mauiPreview;
      if (visible.delete(row)) setRows([...visible]);
    }
    const changes = new MutationObserver((records) => {
      let removed = false;
      for (const record of records) {
        // The server can commit an optimistic message in place. Its row key,
        // pending flag and quick-look capability can change without a mount.
        if (record.type === "attributes" && record.target instanceof Element) {
          if (record.attributeName !== "data-pending" || !record.target.hasAttribute("data-pending"))
            scan(record.target);
          continue;
        }
        for (const node of record.addedNodes) if (node instanceof Element) scan(node);
        if (!removed && (tracked.size || queued.size))
          for (const node of record.removedNodes) if (node instanceof Element) removed = true;
      }
      if (removed) {
        for (const row of tracked.values()) if (!row.message.isConnected) remove(row);
        for (const [msg, clear] of queued) {
          if (!msg.isConnected) {
            clear();
            queued.delete(msg);
          }
        }
      }
    });
    scan(document.body);
    changes.observe(document.body, {
      subtree: true,
      childList: true,
      attributeFilter: ["data-pending", "data-row-key", "data-mention-look"],
    });
    return () => {
      changes.disconnect();
      view.disconnect();
      visible.clear();
      for (const row of tracked.values()) remove(row);
      for (const clear of queued.values()) clear();
      queued.clear();
    };
  }, []);
  return rows.map((row) => row.queued ? <QueuedPreviews key={row.key} row={row} /> : <Previews key={row.key} row={row} />);
}

// Keep Pi's mention and viewer intact. Put the visual targets before the
// paragraph even when an attachment was pasted in the middle of a sentence.
function strip(message: HTMLElement, session?: string) {
  const items = chips(message);
  const tray = document.createElement("div");
  tray.dataset.mauiAttachments = "sent";
  const paints: Array<() => void> = [];
  items.forEach((chip, i) => {
    const button = document.createElement("button");
    button.type = "button";
    const label = "@upload " + (i + 1);
    const name = chip.querySelector('[data-file-chip="said"]')?.textContent?.slice(1) ?? "File";
    chip.dataset.mauiAttached = label;
    chip.dataset.mauiTip = label + " · " + name;
    button.dataset.name = name;
    button.dataset.number = String(i + 1);
    button.dataset.mauiTip = label + " · " + name;
    button.ariaLabel = "View " + name;
    button.onclick = () => chip.click();
    targets.set(chip, button);
    const local = session && message.dataset.transcriptUser === "own" && localBlobs.get(`${session}/${name}`);
    if (local) paints.push(paint(button, local, name));
    tray.append(button);
  });
  items[0]?.closest("p")?.before(tray);
  return () => {
    for (const stop of paints) stop();
    for (const chip of items) {
      targets.delete(chip);
      delete chip.dataset.mauiAttached;
      delete chip.dataset.mauiTip;
    }
    tray.remove();
  };
}
function eligible(chip: Chip) {
  return (
    !chip.closest("[data-transcript-quoted]") &&
    !chip.querySelector("[data-mention-unavailable]") &&
    !!chip.querySelector('[data-file-chip="place"]')
  );
}
function chips(message: HTMLElement) {
  return [...message.querySelectorAll<Chip>(LOOK)].filter(eligible);
}

// Match the exact message and file mention ordinal, not just the name (two
// pastes of image.png have distinct paths). Never resolve a path from prose.
function uploads(row: Row, entry?: EntryRecord): Upload[] {
  if (entry?.id !== row.entry || conversationKey(entry.conversationId) !== row.conversation) return [];
  return mentionUploads(row, entry);
}

function mentionUploads(row: Row, entry: EntryRecord): Upload[] {
  const mentions = ChatEntry.is(entry) ? entry.data.mentions : inputMentions(entry);
  const files = mentions.filter((m) => m.type === FILE);
  const buttons = [...row.message.querySelectorAll(`[data-mention-type="${FILE}"]`)];
  if (files.length !== buttons.length) return [];
  return chips(row.message).flatMap((chip) => {
    const mention = files[buttons.findIndex((button) => chip.contains(button))];
    const subject = mention?.subject as { machine?: MachineId; path?: string } | undefined;
    if (!mention || !subject || typeof subject.machine !== "string" || typeof subject.path !== "string")
      return [];
    if (chip.querySelector('[data-file-chip="said"]')?.textContent !== `@${mention.label}`) return [];
    const names = pathParts(subject.path)?.names;
    if (
      !names ||
      !["Pi", "pi"].includes(names.at(-4) ?? "") ||
      names.at(-3) !== "uploads" ||
      names.at(-2) !== row.session ||
      !mediaKind(subject.path)
    )
      return [];
    return [{ chip, path: subject.path, machine: subject.machine }];
  });
}

// Queued sends have no committed entry. Follow their own inbox item, including
// when this tab never saw the native File (picker, reload, or another device).
const VIEW = ["view"] as const;
function QueuedPreviews({ row }: { row: Row }) {
  const { session, conversation } = row;
  const hold = useHeld(AgentConversation, { session, conversation }, VIEW);
  if (hold.kind !== "ready" || !hold.held.can.read) return null;
  const view = hold.held.data.view as { docs?: {
    "pi.inbox"?: { items?: { id: number; entry?: EntryRecord }[] };
  } } | undefined;
  const entry = view?.docs?.["pi.inbox"]?.items?.find(item => item.id === row.entry)?.entry;
  if (!entry) return null;
  return mentionUploads(row, entry).map((file, i) => <Preview key={i} session={session} file={file} />);
}

function Previews({ row }: { row: Row }) {
  const { session, conversation, entry } = row;
  const hold = useHeld(AgentConversation, { session, conversation }, NONE);
  const read = hold.kind === "ready" ? hold.held.can.read : undefined;
  const { overlap } = useAction(read);
  const [items, setItems] = useState<{ reader: typeof read; files: Upload[] }>();
  useEffect(() => {
    if (!read) {
      if (hold.kind !== "loading") for (const chip of chips(row.message)) delete chip.dataset.mauiPreview;
      return;
    }
    const abort = new AbortController();
    // Skip transient rows during scroll/restore. No view subscription or paging.
    const timer = window.setTimeout(async () => {
      const result = await overlap(async (ctx) => {
        const page = await read.entries(
          { minEntry: entry, maxEntry: entry, limit: 1 },
          withAbortSignal(abort.signal, ctx)
        );
        return uploads(row, page.items[0] as EntryRecord | undefined);
      });
      if (abort.signal.aborted) return;
      const files = result.kind === "done" ? result.value : [];
      for (const chip of chips(row.message))
        if (!files.some((file) => file.chip === chip)) delete chip.dataset.mauiPreview;
      setItems({ reader: read, files });
    }, 160);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [row, entry, read, hold.kind, overlap]);
  return read && items?.reader === read
    ? items.files.slice(0, 4).map((file, i) => <Preview key={i} session={session} file={file} />)
    : null;
}

// A tunneled response may not include Content-Length. Bound the actual
// bytes read; do not buffer an unbounded stream or trust the header alone.
async function boundedImage(response: Response) {
  const MAX_BYTES = 8 * 1024 * 1024;
  const type = response.headers.get("Content-Type")?.split(";")[0]?.trim();
  if (
    !response.ok ||
    !response.body ||
    Number(response.headers.get("Content-Length")) > MAX_BYTES ||
    !type ||
    !/^image\/(png|jpeg|webp|gif|avif)$/i.test(type)
  ) {
    await response.body?.cancel();
    return;
  }
  const reader = response.body.getReader();
  const chunks: BlobPart[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return size ? new Blob(chunks, { type }) : undefined;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      return;
    }
    chunks.push(value);
  }
}

export function Preview({ session, file }: { session: SessionId; file: Upload }) {
  const hold = useHeld(Files, { workspace: session, machine: file.machine }, NONE);
  const files = hold.kind === "ready" ? hold.held.plain : undefined;
  const { overlap } = useAction(hold.kind === "ready" ? hold.held : undefined);
  useEffect(() => {
    const { chip, path } = file;
    if (!files) {
      if (hold.kind !== "loading") delete chip.dataset.mauiPreview;
      return;
    }
    const abort = new AbortController();
    const { signal } = abort;
    let clear: (() => void) | undefined;
    void overlap(async (ctx) => {
      // The player requires same-origin ranged reads (media-src 'self').
      const video = mediaKind(path) === "video";
      const { url } = await files.download(
        { path, lasts: video ? "hour" : "once" },
        withAbortSignal(signal, ctx)
      );
      const target = targets.get(chip) ?? chip;
      if (signal.aborted || !target.isConnected || new URL(url, location.href).origin !== location.origin)
        return;
      if (video) {
        clear = paint(target, url, target.dataset.name ?? "Video");
        return;
      }
      const response = await fetch(url, {
        signal,
        mode: "same-origin",
        redirect: "error",
        cache: "no-store",
      });
      const blob = await boundedImage(response);
      if (!blob || signal.aborted || !target.isConnected) return;
      // A picker can bypass the editor's native change event. Keep the
      // authorized draft image available through the handoff in that case.
      if (target.closest('[data-maui-attachments="draft"]') && target.dataset.name)
        rememberLocalMedia(session, target.dataset.name, blob);
      clear = paint(target, blob, path.split("/").at(-1) ?? "Image");
    });
    return () => {
      abort.abort();
      clear?.();
    };
  }, [file.chip, file.path, files, hold.kind, overlap]);
  return null;
}
