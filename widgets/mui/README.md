# @extended-mark/mui

Extended Mark's documents drawn with [Material UI](https://mui.com/material-ui/). Extended Mark lays the page out and
checks it; Material UI draws what is in it. The document doesn't change.

It is the adapter our own site uses, and isn't published on npm: a set of components is yours to choose and to write. Take
this folder's `src/` as a start for your library's.

```sh
npm install @extended-mark/react @extended-mark/runtime @extended-mark/widgets @mui/material @mui/icons-material @emotion/react @emotion/styled
```

```tsx
import { XtmdDoc } from "@extended-mark/react";
import { Material, material } from "./mui"; // this folder's src/

<Material>
  <XtmdDoc ir={page} components={material} />
</Material>
```

It draws in your `ThemeProvider`'s theme. `components` is the same prop in each of the three ways a page reaches React:

| | |
|---|---|
| Compiled ahead, drawn in the browser | `<XtmdDoc ir={page} components={material} />`, @extended-mark/react |
| Compiled where it is read | `<XtmdLiveDoc source={text} components={material} />`, @extended-mark/react-live |
| Built ahead, with no runtime | `xtmd export docs --engine react --components <drawn>`, then `<Page components={material} />` |

## What there is

- **`material`**: a component for each of core's widgets a reader sees or uses: `label`, `icon`, `press` (buttons, tabs,
  options, toggles, switches, checks and radios), `field`, `slider`, `overlay` (popovers, menus, tooltips and dialogs),
  `paragraph`, `heading`, `bullets`, `item`, `quote`, `code`, `table`, `divider` and `link`.
- **`Material`**: around the page. It gives core's tokens the theme's colours, corners and type, so what Extended Mark
  draws itself (a frame's room, a graph, a canvas, a formula) looks like the rest.
- **`drawn`**: the names in `material`, which `xtmd-react` is told with `--components`.

Layout (`frame`, `flex`, `grid`) and drawing by points (`canvas`, `plane`) stay Extended Mark's in every library: that is
what makes a page hold on a phone whichever one draws it.

## Another library

An adapter is a plain object: core's name for a widget, and the component that draws it. `src/controls.tsx` is most of
the work, and it keeps to one rule: the role, the name and the keys core gives a control stay the same.

```tsx
const mine = { "core/press": ({ node, event }) => <MyButton onClick={() => event("click")}>{node.inputs.label.text}</MyButton> };
```

`npm test` draws a page with every widget on a server and in Chromium, from its IR and as the engine built it.
