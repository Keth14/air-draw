# Air Draw

**Try it: https://keth14.github.io/air-draw/**

Paint with light in the air, using your hand and your camera.

- **Point one finger** to draw. Curl the finger or open your hand to lift the brush. Both hands work.
- **Mandala** repeats your line all round a circle and turns when you stop. **Wings** mirrors it. **Write** draws it as is.
- **Point at a colour or mode** and hold to choose it.
- **Hold a wide open palm still** for about two seconds to burst the art into sparks. Undo brings it back.
- Record up to 60 seconds, or save a photo.
- No camera? Draw with a finger or mouse.

Everything runs on your device. No build step, no server.

## Run

It needs HTTPS or localhost for the camera. Host the folder on GitHub Pages, or run `python3 -m http.server` and open http://localhost:8000.

## Limits

Needs light on your hand; in a dim room the lines get shaky and the app will tell you. Camera tracking is never pixel exact. Video saves as MP4 where the browser supports it, otherwise WebM.

## Credits

[MediaPipe Hands](https://github.com/google-ai-edge/mediapipe) (Apache-2.0), Space Grotesk (OFL). App code: MIT.
