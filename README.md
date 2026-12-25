# Donut anything

Type a thing and watch it spin in ASCII, in the style of `donut.c`.

**Try it: https://donut-anything.vercel.app**

```
npm install
npm run dev
```

Then open http://localhost:3000. `?q=banana` in the address links straight to a shape.

## How it works

Every shape is a cloud of 60,000 points, each with a position, a surface direction and a color.
Each frame rotates them, keeps the closest point per character cell, and picks one of the twelve
`donut.c` characters by how much light hits it.

What you type is looked up in a vocabulary (`src/lib/vocab.ts`, served by `/api/vocab`), which
tolerates typos and loose phrases, and swaps your text for the name it recognised:

1. **Hand-built models** (`src/lib/models.ts`): donut, banana, plane, rocket, heart, saturn,
   christmas tree, snowman, coffee, cube, sphere, pyramid.
2. **Emoji**, about 1,900.
3. **Brand logos**, about 3,700. Add "logo" to prefer these: `apple logo`.
4. **Object icons**, about 4,100.

Everything but the models is a flat picture that `src/lib/inflate.ts` puffs up into 3D. Anything
not in the vocabulary, and all numbers, become 3D letters. Quotes force letters: `"car"`.

- To add a model, write a function in `models.ts` and list its names in `MODELS`.
- To teach it a nickname, add it to `src/lib/preferred.ts`.

## Credits

- Object icons: [game-icons.net](https://game-icons.net) by Lorc, Delapouite and contributors, CC BY 3.0
- Brand logos: [Simple Icons](https://simpleicons.org) and [SVG Logos](https://github.com/gilbarbara/logos), CC0.
  The logos remain trademarks of their owners.
- Flags and icon packaging: [Iconify](https://iconify.design)
- Emoji keywords: [emojilib](https://github.com/muan/emojilib), MIT
