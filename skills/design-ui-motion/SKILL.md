---
name: design-ui-motion
description: Designs interfaces and motion before coding, with a clear visual idea, every state, accessibility and reduced-motion fallbacks. Use for new pages, components, dashboards, landing pages and mobile screens, or when a UI looks generic.
license: Proprietary
---

# Design UI and motion

Settle the design in words before code. Follow the project's design system if it has one.

## Brief

1. **Who and why.** The user, the one main action on this screen, and what they need to see first.
2. **One idea.** A visual idea that comes from the product's own subject. If it would fit any product, it is too generic.
3. **Structure.** Order by importance, at phone and desktop widths.
4. **Type and colour.** A small type scale, and named colours with one accent. Text contrast of at least 4.5:1, or 3:1 for large text.
5. **States.** Empty, loading, error, success, disabled, very long text, no permission. Most unfinished-looking UI is missing these.
6. **Real controls.** Use real buttons, links, inputs and labels, not styled containers.

## Motion

Motion should explain a change: where something came from, or what an action did.

| Use | Duration | Easing |
| --- | --- | --- |
| Hover, press | 100–150 ms | ease-out |
| Enter | 200–300 ms | ease-out |
| Exit | 150–200 ms | ease-in |
| Large or page-level | 300–500 ms | ease-in-out |

- Animate `transform` and `opacity`. Animating size or position makes the page stutter.
- Choose one memorable moment. Do not animate everything.
- Under `prefers-reduced-motion: reduce`, replace movement with a short fade or nothing.
- Never make the user wait for an animation.

## Check the result

Look at it in a browser at 375 px and 1440 px. Use it with only the keyboard and make sure focus is always visible. Turn on reduced motion. Try the longest real content. If you could not open it, say that it has not been checked visually.
