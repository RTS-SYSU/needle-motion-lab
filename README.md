# Needle Motion Lab

[Open the viewer](https://rts-sysu.github.io/needle-motion-lab/) · [Download the offline viewer](https://rts-sysu.github.io/needle-motion-lab/site/needle-motion-lab.zip) · [Download four templates](https://rts-sysu.github.io/needle-motion-lab/site/templates.zip)

Inspect a 3D trajectory, switch between a full view and a projected profile, or run your own JavaScript modules against a local case. The included illustration uses invented, unitless world points. Its scripts read rows by index. There is no built-in device calibration, motion controller, kinematic model or research case library.

## Try it

1. Open the viewer. Choose **Templates** and **Load templates here**, then **Run case**. You can also unzip the four templates and select all four files together.
2. For your own files, select one UTF-8 JSON document and your local modules. Use the individual slots for other filenames. Use a case selector or filter when the document contains multiple cases.
3. Choose **Insertion + withdrawal**, either stage alone, or **Replay recording**. A recording with world-space frames plays without any modules. Other recording formats need a matching replay function.
4. Select an event to seek, inspect its requested and reached values, and play its lead-in. Drag to orbit through either pole. Use the wheel to zoom, right-drag to pan, or pinch and pan with two fingers. Double-click to reset. The profile projects onto a plane through the supplied guide direction. A projection alone cannot establish an intersection.
5. **Stop** terminates the running worker. **Clear** discards the current local inputs and results and returns to the illustration.

## Local files and trust

The page reads selected files into memory. It has no upload endpoint, account, analytics, external script host, or persistent input store. A normal visit requests static site files. Download buttons request the corresponding archives. The app does not submit case data or scripts. Visiting a website necessarily exposes ordinary request metadata to its host.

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

Vectors contain three finite numbers. All distances share the declared scene unit. The reference sphere uses center and radius. An optional iris direction adds a decorative cap. The optional tool array lists cylinders from the tip toward the base, each with length and radius. If omitted the direction line is symbolic. The optional guide has start, axis, inner and outer radii, length and an optional signed offset along the current axis from start. Optional sections list consecutive lengths and outer radii, with an optional inner radius per section. Lengths sum to the total. A sample can override the guide direction with guideAxis or set it to null to hide an unknown guide. A gap is displayed only at a supplied sample, in the declared unit. All thin features have a minimum visible stroke.

Frames may include a phase label. Chapters contain time and name and can share timestamps. Events contain time and may include code, title, detail, point, requested, actual and level ("info", "notice" or "alert"). An optional event view ("home", "focus" or "section") chooses the camera when an event is selected. Use strings including units for requested and actual. Include a frame at the event time for exact inspection. Between samples the display interpolates position and direction and marks the tip value with ≈. Markers, status and evidence are supplied by the case or scripts. The viewer does not detect collisions or check proofs.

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
~~~

The optional browser check needs Playwright resolvable by Node and a local Chrome installation. It uses only synthetic inputs. The build embeds QuickJS, its JavaScript bindings, the digest helper and the 3D math library. See [third-party licenses](site/NOTICE.txt). The public interface is documented here and illustrated by [the template source](src/templates.js).
