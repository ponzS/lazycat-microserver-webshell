export function createDesktopSidebarScrollbar({ documentObject, windowObject, list, content }) {
  const track = documentObject.createElement("div");
  track.className = "desktop-workspace-scrollbar";
  track.setAttribute("aria-hidden", "true");
  const thumb = documentObject.createElement("div");
  thumb.className = "desktop-workspace-scrollbar-thumb";
  track.append(thumb);

  let hideTimer;
  let hovered = false;
  let drag = null;

  const metrics = () => {
    const height = list.clientHeight;
    const scrollRange = list.scrollHeight - height;
    const trackHeight = track.clientHeight;
    const thumbHeight = Math.min(trackHeight, Math.max(22, trackHeight * height / (list.scrollHeight || 1)));
    return { scrollRange, thumbHeight, travel: trackHeight - thumbHeight };
  };
  const reset = () => {
    windowObject.clearTimeout(hideTimer);
    const pointerId = drag?.pointerId;
    drag = null;
    hovered = false;
    track.classList.remove("is-visible", "is-engaged");
    if (pointerId !== undefined && thumb.hasPointerCapture(pointerId)) thumb.releasePointerCapture(pointerId);
  };
  const updateThumb = () => {
    const { scrollRange, thumbHeight, travel } = metrics();
    if (scrollRange <= 0 || travel <= 0) {
      reset();
      return false;
    }
    const progress = Math.min(1, Math.max(0, list.scrollTop / scrollRange));
    thumb.style.height = `${thumbHeight}px`;
    thumb.style.transform = `translateY(${progress * travel}px)`;
    return true;
  };
  const scheduleHide = () => {
    windowObject.clearTimeout(hideTimer);
    if (!hovered && !drag) {
      hideTimer = windowObject.setTimeout(() => track.classList.remove("is-visible"), 650);
    }
  };
  const endDrag = (event) => {
    if (drag?.pointerId !== event.pointerId) return;
    drag = null;
    track.classList.toggle("is-engaged", hovered);
    scheduleHide();
  };

  const onScroll = () => {
    if (!updateThumb()) return;
    track.classList.add("is-visible");
    scheduleHide();
  };
  list.addEventListener("scroll", onScroll, { passive: true });
  thumb.addEventListener("pointerenter", () => {
    hovered = true;
    track.classList.add("is-engaged");
    scheduleHide();
  });
  thumb.addEventListener("pointerleave", () => {
    hovered = false;
    track.classList.toggle("is-engaged", drag !== null);
    scheduleHide();
  });
  thumb.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || drag) return;
    event.preventDefault();
    drag = {
      pointerId: event.pointerId,
      offset: event.clientY - thumb.getBoundingClientRect().top,
    };
    thumb.setPointerCapture(event.pointerId);
    track.classList.add("is-engaged");
    scheduleHide();
  });
  thumb.addEventListener("pointermove", (event) => {
    if (drag?.pointerId !== event.pointerId) return;
    const { scrollRange, travel } = metrics();
    if (scrollRange <= 0 || travel <= 0) return;
    const thumbTop = event.clientY - track.getBoundingClientRect().top - drag.offset;
    list.scrollTop = Math.min(1, Math.max(0, thumbTop / travel)) * scrollRange;
  });
  thumb.addEventListener("lostpointercapture", endDrag);
  thumb.addEventListener("wheel", (event) => {
    if (event.ctrlKey || !event.deltaY) return;
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? list.clientHeight : 1;
    list.scrollTop += event.deltaY * unit;
  }, { passive: false });

  const sizeObserver = new windowObject.ResizeObserver(() => {
    if (track.classList.contains("is-visible")) updateThumb();
  });
  sizeObserver.observe(list);
  sizeObserver.observe(content);
  return {
    track,
    reset,
    dispose() {
      list.removeEventListener("scroll", onScroll);
      sizeObserver.disconnect();
      reset();
    },
  };
}
