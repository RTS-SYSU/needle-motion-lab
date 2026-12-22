# Needle Motion Lab

[Open the viewer](https://rts-sysu.github.io/needle-motion-lab/) · [Download the offline viewer](https://rts-sysu.github.io/needle-motion-lab/site/needle-motion-lab.zip) · [Download four templates](https://rts-sysu.github.io/needle-motion-lab/site/templates.zip)

Inspect a 3D trajectory, switch between a full view and a projected profile, or run your own JavaScript modules against a local case. The included illustration uses invented, unitless world points. Its scripts read rows by index. There is no built-in device calibration, motion controller, kinematic model or research case library.

## Try it

1. Open the viewer. Choose **Templates** and **Load templates here**, then **Run case**. You can also unzip the four templates and select all four files together.
2. For your own files, select one UTF-8 JSON document and your local modules. Use the individual slots for other filenames. Use a case selector or filter when the document contains multiple cases.
3. Choose **Insertion + withdrawal**, either stage alone, or **Replay recording**. A recording with world-space frames plays without any modules. Other recording formats need a matching replay function.
4. Select an event to seek, inspect its requested and reached values, and play its lead-in. Drag to orbit through either pole. Use the wheel to zoom, right-drag to pan, or pinch and pan with two fingers. Double-click the eye to turn the selected point toward you. Double-click empty space to reset. The profile projects onto a plane through the supplied guide direction. A projection alone cannot establish an intersection.
5. **Stop** terminates the running worker. **Clear** discards the current local inputs and results and returns to the illustration.

## Cases

Choose or drop a single recording JSON containing a scene and frames. The first row opens immediately. Select a different row to update the scene and **Case guide** together. This preview runs no scripts. For a source file that needs a reader, select its matching local scripts, choose **Replay recording** and press **Run case**.

The guide appears above the scene. Choose **Show details** and select a time. Each event button opens the corresponding finding even when two events share a time. A separate inspection sample or peak is a navigation aid and adds no event. Without an authored guide the viewer quotes the first alert or observation and the file's own readings. It does not infer a cause. The guide works offline without a model connection. Clear the page to discard the current result.

**Cases** opens the built-in example and lists rows from a selected file. Search by name or identifier. Choose a row to replay it when its inputs are ready. The downloadable app and website use the same empty library. Selecting a file only changes the current tab.

## Ask about a case

On [GitHub Pages](https://rts-sysu.github.io/needle-motion-lab/) open **Ask** (the speech bubble on mobile) and choose **Connect**. Enter a trusted HTTPS API address, a short-lived API key and the provider's model ID. Choose **Use in this tab**. This stores settings in page memory only and sends no test request. Changing the address requires a key for that address. Disconnect in the model settings to forget credentials. Reloading or clearing the viewer also removes them.

Use a gateway that supports [OpenAI-compatible Chat Completions](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create), a Bearer token, non-streaming text and browser CORS from `https://rts-sysu.github.io` for POST with Authorization and Content-Type. Enter the full endpoint ending in `/chat/completions` or the provider's base path (often `/v1`). A bare origin uses `/v1/chat/completions`. URL credentials, query strings, fragments, redirects and HTTP are rejected. There is no relay, shared key or hosted model on this site. The service you choose may charge for requests.

Select a case and run it, or replay a recording, then choose an event. Enter a question in Chinese or English. The model is asked to reply in Chinese. Review the destination, summary and question. Expand **Full request body** to check the exact messages before choosing **Send to model**. A new question includes up to two recent model exchanges from this event, with each previous answer limited to 1,800 characters. Selecting another event, case or language, changing settings or clearing the discussion resets that history. Stopping the request cannot recall data already sent.

**What leaves the viewer.** The service receives the confirmed request body and the key in an Authorization header, plus ordinary browser request metadata. [The summary](src/model.js) uses fixed qualitative labels, such as controller refusal or a contact alert followed by completion. No case text, identifiers, script source, motion parameters, geometry values, numerical readings, trajectory, original timestamps or local inspection replies are included automatically. The browser blocks common pasted values, code and credentials in questions. It cannot identify every secret in prose. Keep questions generic. Review the summary as well as the conversation. Do not send even categorical observations to an unapproved service.

**Key handling.** A key in a browser can be read by compromised page code, extensions or anyone with access to that session. Use an approved gateway with a temporary, scoped, low-quota token. Follow your provider's [key safety guidance](https://help.openai.com/en/articles/5112595-best-practices-for-api-key-safety). Do not enter a production secret. The app does not persist credentials or chats. The chosen provider controls retention on its side.

The page keeps **Details**, **Values**, **Outcome**, **Locate** and **Replay lead-in** independent of the model. An instantaneous event has no prior motion. A multi-case input offers **Examples** and explicit **Run** actions. These controls work without a key, including in the offline ZIP. That ZIP omits the network worker. Model responses are untrusted plain text. They cannot run commands, select files or move the playback cursor. Check any proposed explanation against the original evidence. A template marker is only an illustration.

## Inspect the eye, needle and guide

For recordings that provide a pivot distance, **Profile** shows the fixed pivot and the perpendicular to the tool axis. The dashed line may extend ahead of the tip. The cyan tick is the supplied limit. The radial gap is a separate quantity. A negative gap describes geometric overlap. The drawing does not calculate forces.

**Observed peak** selects a sample supplied by the script. **Replay turn at ½×** plays the whole recorded turn, including the motion after the observation. The small graph plots the offset at supplied samples against time. Its horizontal line marks the limit. The cursor and current readings follow playback. The event card retains the original observation. **Back to event** restores that instant.

In the illustration the entry is on the front half of the eye, outside the iris. To inspect the mounting, select the 4 s marker and choose **View → Pivot → Right → Parallel**. Reduce transparency to see the shell. The centre of the hub base is at the opening and the narrow tube extends into the sphere. Advance to 5 s and 6 s to check that the junction stays in place. The flat base can tilt relative to the curved shell. The viewer does not simulate tissue deformation. All illustration dimensions and positions are invented. Imported scenes keep their supplied geometry.

The opening and iris are landmarks fixed on the eye. Choose **Trocar** to zoom to the moving guide. In the illustration, play through 4–6 seconds to see it turn about the opening. For a stationary camera centre use **View → Pivot**. **Profile** realigns with the guide on every frame, which keeps the guide horizontal even during rotation. Choose **Overview** for a fixed viewing direction.

- **Transparency** ranges from an opaque shell at 0% to a hidden eye at 100%. The eye button toggles visibility. **Fade close-ups** automatically dims the shell near the guide, tip or a finding. Changing the slider in a close-up switches to manual control.
- **View** (V) separates the orbit centre from the viewing direction. Focus on the eye, guide, pivot, tip, a numbered site or the most recent event point. Click a site to pin it. **Needle side**, **Needle axis** and **Guide axis** use the current sample once. Axial views use parallel projection. The centre can still follow the object as the animation advances.
- Drag either the globe or the orientation cube. Click a face to align it, or click the aligned face again to reverse the direction. Hold Alt or Option for fine rotation. Shift plus an arrow key adjusts the view by a degree. Use the three fields or sliders to set azimuth, elevation and roll. Zero angles face the iris when present. Up is defined by the projected opening direction when available. The reference is the scene coordinate system if neither landmark is supplied.
- **360°** orbits once in 12 seconds independent of playback. Drag or click again to stop. Use **Previous view** (Z) to undo a camera change, Home to reset, or **Save view** to keep up to three camera presets in the current page. **Clear** discards them. The camera does not change case time or numerical results.
- **Grid** draws surface coordinates. **Cut guide** opens the near side for inspection. WebGL 2 shows the textured eye, hollow guide and metallic shaft in perspective or parallel projection. Without WebGL, a software renderer draws the same landmarks and trajectories in parallel projection. Its guide cut is an outline of the walls. The 2D profile remains available on both paths. The eye texture, highlights, projected outlines and event markers are visual aids.

## Local files and trust

The page reads selected files into memory. There is no case upload endpoint, analytics script or persistent input store. A normal visit requests static site files. Download buttons fetch the corresponding archives. On the HTTPS site only, confirming a model prompt starts a dedicated [request worker](src/provider.js). The main page retains its restrictive connection policy. The worker gets only the configured credentials, endpoint and reviewed body. It cannot read the viewer DOM. Model errors are shown without echoing provider response bodies.

For confidential work, obtain and inspect the viewer first, verify the copy against the reviewed revision, disconnect from the network, unzip the entire folder and open **index.html** in a recent browser with WebAssembly and workers. No server, package installation or WebGL is needed. A live page can change. Browser extensions, the browser itself and the local device remain part of the trust boundary.

Use only scripts you trust together. All selected modules can run initialization code in the same fresh QuickJS instance and can see the entire case document. There are no guest bindings to browser networking, DOM, storage, files, OS commands or device controls. Worker isolation and input limits reduce risk but provide no formal security guarantee. A script can misreport results, throw, or exhaust its budget. Do not use this research viewer for clinical decisions or device control.

## Script interface

Each script is a self-contained ES module with a synchronous default object export. Choose the names below for multi-file selection. The extension may also be .mjs. External imports and top-level await are unsupported. The load order is kinematics, withdrawal, insertion. Only select modules you want initialized. A plain world-space recording bypasses all scripts.

| File | Required export |
| --- | --- |
| kinematics.js | role equal to "kinematics", prepare(context), pose(q, context, frame). An optional replay(context) handles recordings in other formats. |
| insertion.js | role equal to "insertion" and run(context). |
| withdrawal.js | role equal to "withdrawal" and run(context). |

The case can be a single object, an array of objects or an object with a cases array. Use label, name, id or execution_id to identify the selection. The context contains data (selected row), index (zero based), documentData (parsed document), raw (original text), language ("zh" or "en"), mode ("full", "insertion", "withdrawal" or "recorded") and kinematics. Scripts can use TextEncoder and caseSHA256(Uint8Array) for file binding. The latter returns a Uint8Array. Model-specific validation belongs in the modules.

- **prepare(context)** returns a model object containing scene and initial. The initial state has a numeric array q and time in seconds (default zero). The model is available as context.model to the stage and pose functions.
- **run(context)** receives start with the reached time and q. On continuation, previous holds the preceding output, including optional private state. Return frames, optional events and chapters, and set halt to true when a later stage must not run. A refusal can have exactly one frame. Each stage must include its actual starting frame. The time and state at the join must be identical. The common frame is displayed once. Subsequent times must increase strictly. End times are absolute, never per-stage offsets. The final output can include text fields status, note, comparison and evidence.
- **pose(q, context, frame)** is synchronous. Return a world-space tip and axis, with an optional gap and guideAxis. The axis points from the instrument base to its tip. q is a finite numeric array of 1–256 elements with units defined by the scripts. The viewer never interprets q as world coordinates.
- **replay(context)** returns a display recording with scene, frames and optional events, chapters and text fields. It is called only in recording mode for data without display frames. Like prepare and run, replay may return a promise that settles without external I/O.

### Recording format

This minimal example is also valid as a standalone JSON file.

~~~json
{
  "label": "Illustrative sample",
  "scene": {"center": [0, 0, 0], "radius": 1, "unit": "u"},
  "frames": [
    {"time": 0, "tip": [0, 0, 0], "axis": [1, 0, 0]},
    {"time": 1, "tip": [0.4, 0, 0], "axis": [1, 0, 0]}
  ],
  "events": [
    {"time": 1, "title": "Marker", "point": [0.4, 0, 0], "level": "info"}
  ]
}
~~~

Vectors contain three finite numbers. All distances share the declared scene unit. The reference sphere uses center and radius. An optional iris direction places a decorative iris and pupil. The optional aperture object supplies an outward axis and a positive radius smaller than the eye radius. Its circular rim stays fixed in the sphere frame. An optional sites array holds up to 100 world positions. Samples may reference them with a one-based site number. The optional tool array lists cylinders from the tip toward the base, each with length and radius. If omitted the direction line is symbolic. The optional guide has start, axis, inner and outer radii, length and an optional signed offset along the current axis from start. Optional sections list consecutive lengths and outer radii, with an optional inner radius per section. Lengths sum to the total. The guide starts at the fixed reference point start plus offset along its current direction. Supply guideAxis in each pose to turn it about start. Omitting guideAxis uses the fixed scene guide axis. An explicit null hides an unknown guide. The renderer never derives guide motion from the needle. The illustration supplies both directions as invented values in its rows. Independent directions are supported. A gap is displayed only at a supplied sample, in the declared unit. The software and profile views give thin strokes a minimum screen width. The WebGL meshes use the supplied radii.

Frames may include a phase label. Chapters contain time and name and can share timestamps. Events contain time and may include code, title, detail, point, requested, actual and level ("info", "notice" or "alert"). An optional event view ("home", "focus" or "section") chooses the camera when an event is selected. Use strings including units for requested and actual. Include a frame at the event time for exact inspection. Between samples the display interpolates position and direction and marks the tip value with ≈. Markers, status and evidence are supplied by the case or scripts. The viewer does not detect collisions or check proofs.

### Optional case guide

Supply a `reading` object on each recording or returned result. Its `zh` and `en` entries each contain plain text `title`, `summary` and optional `why` fields, limited to 160, 600 and 1,200 characters. An optional `reading.sample` in seconds must match a frame time exactly. An event can include an alternate `translation` with `language` (`zh` or `en`), `title` and `detail`. The viewer uses the chosen language at import and on subsequent switches. Neither the guide nor these free-text fields are included in automatic model context. A guide supplied by a file is a display annotation. It cannot load another file or authenticate evidence.

### Optional profile measurements

Set `scene.guide.axisLimit` to a positive distance in scene units when `guide.start` is the fixed pivot. Use `axisCheck: true` and `view: "section"` on a distance event. Its requested and actual fields then describe the limit and observed offset. A pose can include `axisPeak: true` at the observed maximum. An event or peak pose can supply `turn: [start, end]` in seconds within the recording. The interval must contain that sample. Keep the supplied material point, if any, independent of the axis projection. These optional fields change only the display. The recording or script determines engagement, observations and peak times.

### Limits

A case file can contain 1–1,000 cases up to 16 MiB in total. Each script is limited to 1 MiB. The interpreter has a 128 MiB allocation budget and a 30 second execution deadline, with a separate 45 second worker timeout. Browser overhead is additional. The output limit is 12 Mi UTF-16 code units, 30,000 samples, 1,000 events, 300 chapters and 24 tool or guide sections. The event list retains all events. The timeline shows up to 100 ticks. Very long trails use a reduced set of points for drawing. Calculations and event timestamps remain the script's responsibility.

## Development and publication

Use a dedicated checkout of this repository. Keep local inputs outside the checkout, including screenshots and recorded test output. Never add private files, histories, datasets or full simulator bundles. For an update run git pull --ff-only, review only the intended source changes, rebuild, inspect the generated files, test and publish the reviewed changes to main. Pages serves the repository root. The offline ZIP uses a fixed file list. It contains the same display code as the site. After staging the intended files, run python3 -IB release.py. This checks the explicit file list, rebuilds the client and compares every archive entry to the staged site. Review the source diff separately. File checks cannot establish that code is safe or free of confidential information.

Use Node.js 22.12+ and Python 3.10+ for development.

~~~sh
npm ci --ignore-scripts
npm run build
npm test
npm run check:browser
node tests/model.cjs
node tests/viewport.cjs
~~~

The optional browser check needs Playwright resolvable by Node and a local Chrome installation. It uses only synthetic inputs. The viewport check exercises WebGL 2 and software projection with the illustration. Pass the path to an extracted index.html as an argument to either browser script to check a specific offline copy. The build embeds QuickJS, its JavaScript bindings, the digest helper and the 3D math library. See [third-party licenses](site/NOTICE.txt). The public interface is documented here and illustrated by [the template source](src/templates.js).

The [model check](tests/model.cjs) uses synthetic records, a dummy token and intercepted requests. It covers the Chinese dialogue, privacy preview, history reset, credentials, cancellations, redirects, errors and text rendering. With `--live` it reads deployed static assets while still intercepting the test provider. For a real completion test set `LAB_TEST_PORT` to a loopback Chat Completions test service. No user credentials are needed. An intercepted request does not verify your provider's CORS, authorization or output quality.
