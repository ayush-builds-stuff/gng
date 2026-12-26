// The camera in the message box, with Chrome's made-up cameras (a moving picture, two of them).
import assert from "node:assert/strict";
import { inBrowser } from "./driver.mjs";

const C = "Chai Club";
const OPEN = ".composer [aria-label='Take a photo']", SHUTTER = "[aria-label='Take photo']", FLIP = "[aria-label='Switch camera']";

/** Opens the chat, keeping an eye on every camera that's turned on. */
async function ready(p) {
  await p.start(C);
  await p.run(() => {
    const md = navigator.mediaDevices, get = md.getUserMedia.bind(md);
    globalThis.cams = []; globalThis.asked = [];
    md.getUserMedia = async (want) => { asked.push(want); const s = await get(want); cams.push(...s.getTracks()); return s; };
  });
}
const on = (p) => p.run(() => cams.filter((t) => t.readyState === "live").length);
const refuse = (p, name) => p.run((n) => { globalThis.real ??= navigator.mediaDevices.getUserMedia; navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("no", n); }; }, name);
const shoot = async (p) => { await p.click(OPEN); await p.click(SHUTTER); await p.see(".camera img"); };
const pictures = (p) => p.run(async (c) => (await (await T.friend("Asha Rao")).messages(T.chat(c).id)).filter((m) => m.payload.t === "image").length, C);

inBrowser("take a photo and send it: friends get the picture, encrypted, and the camera goes off", async (p) => {
  await ready(p);
  await p.click(OPEN);
  await p.until(() => { const v = document.querySelector(".camera video"); return v?.videoWidth > 0 && !v.paused; });
  assert.equal(await on(p), 1);
  assert.deepEqual(await p.run(() => asked.map((a) => [a.audio ?? false, !!a.video])), [[false, true]], "the microphone isn't asked for");
  await p.click(SHUTTER);
  await p.see(".camera img");
  assert.equal(await on(p), 0, "off as soon as it's taken");
  assert.equal(await pictures(p), 0, "nothing is sent before you say so");
  await p.click(".camera button", "Send");
  await p.gone(".camera");
  await p.see(".bubble.mine.image img:not(.loading)");
  const got = await p.run(async (c) => {
    const asha = await T.friend("Asha Rao");
    const wait = async () => (await asha.messages(T.chat(c).id)).findLast((m) => m.payload.t === "image") ?? new Promise((r) => setTimeout(r, 50)).then(wait);
    const { media } = (await wait()).payload;
    const bitmap = await createImageBitmap(await (await fetch(await asha.mediaUrl(media))).blob());
    const canvas = Object.assign(document.createElement("canvas"), { width: bitmap.width, height: bitmap.height }), g = canvas.getContext("2d");
    g.drawImage(bitmap, 0, 0);
    const stored = new Uint8Array(await T.server.files.get(media.path).arrayBuffer());
    return { mime: media.mime, said: [media.w, media.h], real: [bitmap.width, bitmap.height], thumb: media.thumb.length, colours: new Set(new Uint32Array(g.getImageData(0, 0, bitmap.width, bitmap.height).data.buffer)).size, startsLikeJpeg: stored[0] === 255 && stored[1] === 216 };
  }, C);
  assert.equal(got.mime, "image/jpeg");
  assert.deepEqual(got.said, got.real);
  assert.ok(got.real[0] >= 320 && Math.max(...got.real) <= 2048, String(got.real));
  assert.ok(got.colours > 5, "a real picture, not a blank one");
  assert.ok(got.thumb > 50);
  assert.equal(got.startsLikeJpeg, false, "the server only sees it encrypted");
  assert.equal(await pictures(p), 1);
});

inBrowser("retaking a photo, and closing without sending", async (p) => {
  await ready(p);
  await shoot(p);
  await p.click(".camera button", "Retake");
  await p.see(".camera video");
  await p.gone(".camera img");
  await p.click(SHUTTER);
  await p.see(".camera img");
  await p.click(".camera [aria-label=Close]");
  await p.gone(".camera");
  await p.click(OPEN);
  await p.until(() => !$t("[aria-label='Take photo']").disabled);
  await p.key("Escape");
  await p.gone(".camera");
  await p.until(() => cams.every((t) => t.readyState === "ended"));
  assert.equal(await p.run(() => cams.length), 3);
  assert.equal(await pictures(p), 0);
});

inBrowser("a photo that couldn't be sent stays, and goes once when tried again", async (p) => {
  p.expect(/Failed to fetch/);
  await ready(p);
  await p.run(() => { const up = T.server.files.set; T.server.files.set = function () { T.server.files.set = up; throw new Error("Failed to fetch"); }; });
  await shoot(p);
  await p.click(".camera button", "Send");
  await p.see("#toast", "You're offline");
  await p.see(".camera img");
  await p.click(".camera button", "Send");
  await p.gone(".camera");
  await p.see(".bubble.mine.image");
  await p.until(async (c) => (await (await T.friend("Asha Rao")).messages(T.chat(c).id)).some((m) => m.payload.t === "image"), C);
  assert.equal(await pictures(p), 1);
});

inBrowser("closing while a photo is being sent stops it", async (p) => {
  await ready(p);
  await p.run(() => { const up = T.Backend.prototype.upload; T.Backend.prototype.upload = async function (...a) { await new Promise((r) => { globalThis.letGo = r; }); const m = await up.apply(this, a); globalThis.uploaded = true; return m; }; });
  await shoot(p);
  await p.click(".camera button", "Send");
  await p.see(".camera button", "Sending…");
  await p.until(() => !!globalThis.letGo);
  await p.click(".camera [aria-label=Close]");
  await p.gone(".camera");
  await p.run(() => letGo());
  await p.until(() => globalThis.uploaded);
  await p.write("after");
  await p.see(".bubble.mine", "after");
  await p.gone(".bubble.mine.image");
  assert.equal(await pictures(p), 0);
});

inBrowser("a photo can be a reply, and keeps what you were writing", async (p) => {
  await ready(p);
  await p.run((c) => T.says("Asha", "show me", c), C);
  await p.click(".bubble", "show me", { button: "right" });
  await p.click(".menu [role=menuitem]", "Reply");
  await p.type("half a thought", ".composer textarea");
  await shoot(p);
  await p.click(".camera button", "Send");
  await p.see(".bubble.mine.image", "show me");
  await p.gone(".context");
  assert.equal(await p.run(() => document.querySelector(".composer textarea").value), "half a thought");
});

inBrowser("no camera, not allowed, busy: it says so, and can be tried again", async (p) => {
  await ready(p);
  for (const [name, says] of [["NotAllowedError", "isn't allowed to use the camera"], ["NotFoundError", "No camera found"], ["NotReadableError", "The camera is busy"], ["AbortError", "Couldn't start the camera"]]) {
    await refuse(p, name);
    await p.click(OPEN);
    await p.see(".camera [role=alert]", says);
    await p.gone(SHUTTER);
    await p.key("Escape");
    await p.gone(".camera");
  }
  await p.click(OPEN);
  await p.see(".camera [role=alert]");
  await p.run(() => { navigator.mediaDevices.getUserMedia = real; });
  await p.click(".camera button", "Try again");
  await p.click(SHUTTER);
  await p.see(".camera img");
});

inBrowser("a camera that's unplugged, and a browser without one", async (p) => {
  await ready(p);
  await p.click(OPEN);
  await p.until(() => !$t("[aria-label='Take photo']").disabled);
  await p.run(() => { cams[0].dispatchEvent(new Event("ended")); });
  await p.see(".camera [role=alert]", "The camera stopped");
  await p.key("Escape");
  await p.gone(".camera");
  await p.run(() => { Object.defineProperty(navigator, "mediaDevices", { value: undefined, configurable: true }); });
  await p.click(OPEN);
  await p.see(".camera [role=alert]", "This browser can't use the camera");
});

inBrowser("the camera never stays on: closed while asking, or leaving the chat", async (p) => {
  await ready(p);
  await p.run(() => { const get = navigator.mediaDevices.getUserMedia; globalThis.real = get; navigator.mediaDevices.getUserMedia = async (w) => { await new Promise((r) => { globalThis.allow = r; }); return get(w); }; });
  await p.click(OPEN);
  await p.until(() => !!globalThis.allow);
  await p.key("Escape");
  await p.gone(".camera");
  await p.run(() => allow());
  await p.until(() => cams.length === 1 && cams[0].readyState === "ended");
  await p.run(() => { navigator.mediaDevices.getUserMedia = real; });
  await p.click(OPEN);
  await p.until(() => !$t("[aria-label='Take photo']").disabled);
  await p.run(() => history.back());
  await p.gone(".camera");
  await p.until(() => cams.length === 2 && cams.every((t) => t.readyState === "ended"));
});

inBrowser("switching cameras, only when there's another one", async (p) => {
  await ready(p);
  await p.click(OPEN);
  await p.click(FLIP);
  await p.until(() => cams.length === 2 && !$t("[aria-label='Take photo']").disabled);
  assert.equal(await on(p), 1, "the first one is off");
  const [a, b] = await p.run(() => asked.map((x) => JSON.stringify(x.video)));
  assert.notEqual(a, b);
  assert.notEqual(...await p.run(() => cams.map((t) => t.getSettings().deviceId)), "really the other one");
  await p.key("Escape");
  await p.gone(".camera");
  await p.run(() => { const md = navigator.mediaDevices, list = md.enumerateDevices.bind(md); md.enumerateDevices = async () => (await list()).filter((d) => d.kind !== "videoinput").concat({ kind: "videoinput", deviceId: "only" }); });
  await p.click(OPEN);
  await p.until(() => !$t("[aria-label='Take photo']").disabled);
  await p.gone(FLIP);
});

inBrowser("on a phone, switching goes between front and back", async (p) => {
  await p.size(390, 844, true);
  await ready(p);
  // Chrome's made-up cameras don't say which way they face, so these do.
  await p.run(() => {
    const get = navigator.mediaDevices.getUserMedia;
    navigator.mediaDevices.getUserMedia = async ({ video }) => {
      const s = await get({ video: true }), way = video.facingMode.exact ?? video.facingMode.ideal;
      s.getVideoTracks()[0].getSettings = () => ({ facingMode: way });
      (globalThis.ways ??= []).push(way);
      return s;
    };
  });
  await p.click(OPEN);
  for (const n of [2, 3]) { await p.click(FLIP); await p.until((x) => ways.length === x && !$t("[aria-label='Take photo']").disabled, n); }
  assert.deepEqual(await p.run(() => ways), ["environment", "user", "environment"]);
  assert.equal(await on(p), 1);
});

inBrowser("facing you it's a mirror, facing away it isn't", async (p) => {
  await ready(p);
  for (const [way, mirrored] of [["user", true], ["environment", false]]) {
    await p.run((w) => { MediaStreamTrack.prototype.getSettings = () => ({ facingMode: w }); }, way);
    await p.click(OPEN);
    await p.until(() => !$t("[aria-label='Take photo']").disabled);
    assert.equal(await p.run(() => document.querySelector(".camera video").classList.contains("mirror")), mirrored, way);
    await p.key("Escape");
    await p.gone(".camera");
  }
});

for (const [width, height, touch] of [[340, 640, true], [390, 844, true], [844, 390, true], [1280, 800, false]]) {
  inBrowser(`the camera fits at ${width} by ${height}`, async (p) => {
    await p.size(width, height, touch);
    await ready(p);
    await p.click(OPEN);
    const check = async (where) => {
      await p.until(() => document.getAnimations().every((a) => a.playState !== "running"));
      const bad = await p.run((least) => [...document.querySelectorAll(".camera button, .camera-view")].filter((e) => e.checkVisibility()).map((e) => [e, e.getBoundingClientRect()])
        .filter(([e, b]) => b.left < 0 || b.right > innerWidth || b.top < 0 || b.bottom > innerHeight || (e.matches("button") && (b.width < least || b.height < least))).map(([e, b]) => `${e.className} ${JSON.stringify(b)}`), touch ? 44 : 36);
      assert.deepEqual(bad, [], where);
    };
    await p.see(FLIP);
    await check("camera");
    const first = await p.run(() => asked[0].video.facingMode.ideal);
    assert.equal(first, touch ? "environment" : "user", "a phone starts with the back camera");
    await p.click(SHUTTER);
    await p.see(".camera img");
    await check("photo");
  });
}

inBrowser("on a phone the button makes room while you write", async (p) => {
  await p.size(390, 844, true);
  await ready(p);
  await p.see(OPEN);
  await p.type("hi", ".composer textarea");
  await p.gone(OPEN);
  await p.fill(".composer textarea", " ");
  await p.see(OPEN);
});

inBrowser("no camera button where you can't write", async (p) => {
  await p.start(C, {});
  await p.see(OPEN);
  await p.click("[aria-label='Record a voice message']");
  await p.see(".recording");
  await p.gone(OPEN);
  await p.click("[aria-label='Delete recording']");
  await p.see(OPEN);
});
