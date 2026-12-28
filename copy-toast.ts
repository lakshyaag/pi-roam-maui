// Shows a quiet Maui toast when Cmd/Ctrl+L copies the current session link.
export function watchCopyLinkToast(): () => void {
	let toast: HTMLDivElement | null = null;
	let hideTimer = 0;

	const show = (label: string) => {
		window.clearTimeout(hideTimer);
		if (!toast) {
			toast = document.createElement("div");
			toast.dataset.mauiToast = "";
			toast.setAttribute("role", "status");
			toast.setAttribute("aria-live", "polite");
			document.body.append(toast);
		}
		toast.textContent = label;
		toast.dataset.open = "";
		hideTimer = window.setTimeout(() => {
			if (!toast) return;
			delete toast.dataset.open;
		}, 1600);
	};

	const onKeyDown = (e: KeyboardEvent) => {
		if (e.repeat || e.shiftKey || e.altKey || !(e.metaKey || e.ctrlKey)) return;
		if (e.key.toLowerCase() !== "l") return;
		if (!document.querySelector("[data-coding-session]")) return;
		show("Link copied");
	};

	window.addEventListener("keydown", onKeyDown, true);
	return () => {
		window.removeEventListener("keydown", onKeyDown, true);
		window.clearTimeout(hideTimer);
		toast?.remove();
		toast = null;
	};
}
