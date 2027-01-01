# Where is Allah?

`/ain-allah/` is a scroll story for a general audience: the answer first, then eight pieces of evidence. `/ain-allah/sources/` keeps the full collection (45 entries plus five explanatory topics) with search, copy and print. Old links such as `/ain-allah/#muslim-537a` forward to the sources page.

## Updating

- `evidence.json`: every quotation, used by both pages. `wording.mjs`: the five explanatory topics.
- `story.mjs`: story page text and markup. `story.css`, `story.js`: its look, the WebGL sky and the interactions.
- `sources/render.mjs`, `sources/style.css`, `sources/app.js`: the sources page.
- Run `node ain-allah/build.mjs` from the repository root and commit the generated `index.html` and `sources/index.html`. Raise the `?v=` numbers in both templates when CSS or JS changes.

## Rules for the visuals

- The animations show creation only. Never depict Allah, His Throne, the Prophet, any other prophet, or angels. The story says so at "The picture stops here".
- Keep the note that the rising words are only a picture of the meaning.
- Stay readable without JavaScript, and respect reduced motion.

## Rules for the text

Keep Arabic quotations, references, English meanings, excerpt markers and attribution together. Qur'an text was checked against Quran.com's Uthmani API and hadith against the linked Arabic. Zaynab's words are a Companion report. Abu al-Aliyah and Mujahid are al-Bukhari's chapter-heading citations. Consensus reports are attributed claims with a scope. Keep al-Dhahabi's qualification of al-Sijzi's "bi-dhatihi". Attribute the four istiwa glosses to Ibn al-Qayyim; do not claim unanimity for istiqrar. Say "above the Throne" for the belief and "rose over the Throne" for istiwa. In the Night Journey, Muslim 162a gives reductions of five at a time, down to five prayers counted as fifty.

Recitation streams from EveryAyah (Yasser al-Dosari). Fonts are self-hosted (SIL Open Font License).
