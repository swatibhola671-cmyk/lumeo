// Lumeo — landing page interactions
// Builds the scrolling "filmstrip" strip with placeholder frames,
// duplicating the set so the CSS marquee loop is seamless.

(function () {
  const track = document.getElementById("filmstrip-track");
  if (!track) return;

  const frames = [
    { seed: "lumeo-strip-1", type: "image" },
    { seed: "lumeo-strip-2", type: "video" },
    { seed: "lumeo-strip-3", type: "image" },
    { seed: "lumeo-strip-4", type: "video" },
    { seed: "lumeo-strip-5", type: "image" },
    { seed: "lumeo-strip-6", type: "image" },
    { seed: "lumeo-strip-7", type: "video" },
    { seed: "lumeo-strip-8", type: "image" },
  ];

  function buildFrame({ seed, type }) {
    const wrap = document.createElement("div");
    wrap.className = "frame";

    const img = document.createElement("img");
    img.src = `https://picsum.photos/seed/${seed}/320/200`;
    img.alt = "";
    img.loading = "lazy";

    const tag = document.createElement("span");
    tag.className = `frame__tag frame__tag--${type}`;
    tag.textContent = type === "video" ? "video" : "image";

    wrap.appendChild(img);
    wrap.appendChild(tag);
    return wrap;
  }

  // Render the set twice back-to-back so the -50% scroll loop is seamless.
  [...frames, ...frames].forEach((frame) => {
    track.appendChild(buildFrame(frame));
  });
})();
