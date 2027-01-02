<div align="center">

<img src="icons/icon-192.png" width="96" alt="Sthira icon">

# Sthira

**Your steady yoga coach, in the browser.**

Sthira (Sanskrit for "steady") watches your pose through the camera, counts reps and holds, and guides you by voice. No account, no server, nothing leaves your device.

<a href="https://sush0408.github.io/Sthira/"><img src="https://img.shields.io/badge/Try%20it%20live-f6b21b?style=for-the-badge&logoColor=2a1808&labelColor=2a1808" alt="Try it live"></a>

<a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-2a1808" alt="MIT licence"></a>
<img src="https://img.shields.io/badge/PWA-installable%2C%20offline-a80f4a" alt="Installable PWA, works offline">
<img src="https://img.shields.io/badge/privacy-on--device-2a1808" alt="Runs on-device">
<a href="https://github.com/sush0408/Sthira/labels/good%20first%20issue"><img src="https://img.shields.io/github/issues/sush0408/Sthira/good%20first%20issue?color=f6b21b&label=good%20first%20issues" alt="Good first issues"></a>

<br>

<a href="https://sush0408.github.io/Sthira/"><img src="docs/screenshots.png" alt="Sthira on a phone: the home page, the progress page (sample data), the animated pose explanation and a pose in progress" width="880"></a>

<br><br>

<table>
  <tr>
    <td align="center" width="440">
      <sub>TITLE SPONSOR</sub><br><br>
      <a href="https://moveboard.in"><img src="assets/moveboard.jpg" alt="Moveboard" height="64"></a>
    </td>
    <td align="center" width="440">
      <sub>BUILT BY</sub><br><br>
      <a href="https://wityliti.io"><img src="assets/wityliti.png" alt="Wityliti" height="64"></a><br>
      <a href="https://wityliti.io"><b>Wityliti</b></a>
    </td>
  </tr>
</table>

</div>

## What it does

- No server and no account. Pose tracking runs on your device, and video never leaves it.
- Works in Chrome and Safari on phone, iPad and laptop.
- A session library of 13 templates, filtered by focus: full body, back and belly, core and strength, hips and legs, balance, shoulders and neck, calm. Each can run short, normal or long.
- A builder for your own sessions: mix any of the 28 poses with any meditation, set reps, seconds or minutes, reorder, save.
- Meditation: breath awareness, body scan, loving kindness, yoga nidra, four breathing practices and a silent timer, 2 to 45 minutes, guided in English and Hindi.
- Background sound for yoga and meditation: tanpura, flute, singing bowls, pads, rain and ocean, made on the device, so there is nothing to license and it works offline. Or play your own Spotify, Apple Music or YouTube Music app and let Sthira talk over it.
- Progress: minutes per week, days against your goal, and for camera-tracked poses how depth, stillness, time in the pose and corrections change over time. A change is only reported after 6 sessions and when it is bigger than camera error.
- Plans of 10 to 21 days, one short session a day. Missing a day breaks nothing.
- A plan finder for new people: three questions, one plan.
- Pause screen with resume, previous step and end. On a phone, Back closes what is open, and a call pauses the session.
- A daily reminder through your own calendar.
- A suggested session each day, with the reason.
- Your data stays yours: back up to a file, export a spreadsheet, or keep a copy in your own Google Drive once the site owner [turns it on](docs/google-drive.md). There is no Sthira server. See [privacy](https://sush0408.github.io/Sthira/privacy.html).
- English and Hindi (हिन्दी), spoken and on screen. The Hindi is a draft: corrections are very welcome.
- A natural recorded coach voice, built in and offline, in English and Hindi. You can switch to a voice from your device, change the speed, and choose how often poses are explained.
- Before each pose, a full-screen explanation with a moving figure shows how to do it. "Start now" skips it.
- A small moving reference figure on the camera screen shows each pose. Tap it to enlarge.
- A camera check at the start tells you aloud how to move the phone or mat until it sees you head to feet.
- Steady Sound: in tree, warrior two, chair and plank, a soft hum drifts out of tune when you wobble and settles as you become still, so you can hear your balance without looking. Turn it off in settings.
- Left and right: after tree, warrior two or a lying twist with the camera on, the finish screen compares how much you swayed on each side, and the coach tells you which side was steadier.
- If it can't see a pose clearly, it times that step instead of getting stuck. A voice-only mode works with no camera.

## Install as an app

Sthira is a PWA. Open the link above on your phone, then:

- Android (Chrome): tap **Install** on the home page, or menu > Add to Home screen.
- iPhone and iPad (Safari): Share > Add to Home Screen.

It then opens full screen and works offline after the first load.

## Status

Early. The pose rules were tested with simulated poses, not yet with many real people, so the angle thresholds are first guesses. Expect miscounts, and please open an issue with what you saw.

This is a practice guide, not a teacher and not medical advice. Move gently and stop if anything hurts.

## Setup

1. Lay the mat with its long side facing the phone, 2 to 3 metres away.
2. Floor routine: phone low and turned sideways. Standing routine: phone upright at waist height.
3. Keep the light in front of you, not behind.

## Run locally

It is plain static files with no build step. The camera needs `https` or `localhost`:

```
python3 -m http.server 8000
```

Then open http://localhost:8000.

Run the tests with `node --test test/*.test.mjs` (Node 22 or newer).

## How it works

- `index.html`: the page, camera, skeleton drawing and voice controls.
- `voice.js`, `voice/`: the recorded coach voice, one clip per sentence. Made by `tools/voice/build.py`; after changing a spoken line, run it again.
- `figures.js`: the reference figure for each pose, shown on the camera screen.
- `manifest.webmanifest`, `sw.js`, `icons/`: the installable app shell and offline cache.
- `coach.js`: joint-angle maths, the routines and the session engine. It has no DOM code, so it can be tested under Node.
- `steady.js`: the steadiness measure (sway of the shoulders and hips) and the Steady Sound drone. Add `steady: true` to a hold pose to use it. It also compares left with right for poses that have `sides`.
- `progress.js`: practice log format, merging two copies, trends and suggestions. Plain logic, no browser code.
- `plans.js`: the plans and the calendar reminder. To add a plan, add an entry to `PLANS` and its Hindi to `hi.js`.
- `meditate.js`: meditation scripts and the engine that times them. To add one, add an entry to `MEDITATIONS`, its Hindi to `hi.js`, and rebuild the voice.
- `music.js`: the background music, built with Web Audio.
- `drive.js` and `config.js`: optional Google Drive backup.
- `vendor/` and `model/`: MediaPipe Pose Landmarker (see `NOTICE.md`).

`POSES` in `coach.js` holds every pose: `reps` poses give a signal that swings (such as hip angle in bridge), `hold` poses give an `inPose` test and a spoken `fix`. A pose without a `ready` test is timed instead of tracked. `TEMPLATES` lists the sessions as `[pose, target]` items. To add a pose, add an entry to `POSES` and a figure with the same id to `figures.js`.

## Native apps

Planned. Apple Health and Android's Health Connect can only be reached from a native app, so they come with it. `coach.js` has no browser code in it, so the same pose rules and session engine can drive a native shell. The likely first step is wrapping this web app with Capacitor for the Play Store and App Store, then moving the camera and pose tracking to the native MediaPipe SDKs if performance needs it.

## Contributing

Useful help: testing with real bodies and reporting where it miscounts, tuning thresholds, adding poses (surya namaskar is the obvious next one), and voices in Indian languages.

## Contributors

Thanks to everyone who has improved Sthira.

- [Ayan Baksi](https://github.com/ayanbaksi): Steady Sound, the hum that settles as you become still ([#15](https://github.com/sush0408/Sthira/pull/15)), and the contributing guide for it ([#16](https://github.com/sush0408/Sthira/pull/16))

Your name belongs here too: see [CONTRIBUTING.md](CONTRIBUTING.md).

## Built by and sponsored by

<table>
  <tr>
    <td align="center" width="50%">
      <sub>TITLE SPONSOR</sub><br><br>
      <a href="https://moveboard.in"><img src="assets/moveboard.jpg" alt="Moveboard" height="72"></a><br><br>
      Home wall bars for training at home.<br>Moveboard backs Sthira so that anyone can practise for free.
    </td>
    <td align="center" width="50%">
      <sub>BUILT BY</sub><br><br>
      <a href="https://wityliti.io"><img src="assets/wityliti.png" alt="Wityliti" height="72"></a><br>
      <a href="https://wityliti.io"><b>Wityliti</b></a><br>
      Sthira is designed, built and maintained by the team at Wityliti.
    </td>
  </tr>
</table>

Want to support Sthira too? Open an issue or get in touch through [Wityliti](https://wityliti.io).

## Licence

MIT for this project's code. MediaPipe files are Apache 2.0, see `NOTICE.md`.
