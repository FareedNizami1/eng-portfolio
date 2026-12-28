# Fareed's engineering portfolio

Next.js 16, React 19, TypeScript, Tailwind CSS 4, Motion and React Three Fiber. Every page is built to static HTML, so it can go on Vercel, Netlify, GitHub Pages or any web host.

On Windows, double-click `start-website.bat`. It installs what's needed the first time, then opens the site. It needs [Node.js](https://nodejs.org) (LTS version). Or use a terminal in this folder:

    npm install
    npm run dev        # work on the site at http://localhost:3000
    npm run build      # writes the finished site to ./out

## Add a project

1. Run `npm run new-project drone-frame`. This makes `content/projects/drone-frame`.
2. Put pictures, videos and 3D models in its `media` folder. Pictures can be any size: the build makes small versions.
3. Fill in `project.ts`. Delete the `draft` line when it's ready to publish.
4. If `npm run dev` is already running, run `npm run content` in a second terminal so it picks up the new files.

The project then appears on the home page and gets its own page. Nothing else needs to change.

| In project.ts | What it does |
| --- | --- |
| `results` | The large numbers |
| `cover`, `aside` | Pictures on the home page (one large, up to two small) |
| `sections` | The project page: `text`, `list`, `specs` and `gallery` blocks, in any order |
| `papers`, `alsoUsed` | Papers the project builds on, shown at the end with links |
| `video` | An MP4 that loads only when someone presses play. Aim for under 10 MB |
| `model` | A `.glb` file for the 3D viewer. Aim for under 5 MB |
| `parts` | For `kind: "cad"`: the parts in the CAD viewer |

## Change everything else

| To change | Edit |
| --- | --- |
| Name, headline, links, about, skills | `content/site.ts` |
| Jobs | `content/experience.ts` |
| Schools, courses, certificates | `content/education.ts` |
| Logos | `content/logos` |
| Resume | `public/resume.pdf` |
| Colors | `app/themes.css`, names in `content/themes.ts` |
| Order of sections | `app/page.tsx` |

Courses stay hidden on the live site until the list has one. To see drafts and empty sections in a build, run `$env:SHOW_DRAFTS=1; npm run build` in PowerShell (`SHOW_DRAFTS=1 npm run build` on a Mac or Linux). Close that terminal afterwards, or run `$env:SHOW_DRAFTS=""`, before you build the live version.

## Demos, labels, circuits and charts

- **Demo:** each one is a file in `components/demos`, listed in `registry.ts`. A project uses one with `demo: { id: "engine", title: "...", hint: "..." }`. It downloads only when its page needs it. To add one, start from `Engine.tsx` and `kit.tsx`.
- **Labels:** put `<Label text="Ring gear" position={[x, y, z]} />` inside a part in a demo. The bubble, the arrow and the show and hide button come by themselves.
- **Circuit:** `circuit.ts` in a project folder lists the parts and wires. The 3D models are in `components/circuit`.
- **Charts and materials:** add a section with `type: "charts"` (bars, ring or scatter) or `type: "materials"`. Copy one from an existing project.
- The robotic arm uses the link lengths and elbow limits of the real one (`lib/arm-kinematics.ts`). The robot in the hero is built in `components/robot/parts.ts` and moved by the poses in `lib/humanoid.ts`. Its still pictures are `public/hero-robot-600.webp` and `-1200.webp`; make them again if you change its shape.
- `coverScene: "converter"` in a `project.ts` shows the live charging circuit (`components/ConverterCircuit.tsx`) in place of the cover picture.
