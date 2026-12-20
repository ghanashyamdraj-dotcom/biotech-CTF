# Targeted Biotechnology CTF fixes

This bundle contains only the requested Flag 5, Flag 8, and Flag 9 updates.

## Apply

1. Extract this ZIP into the root of your existing `biotech-CTF` repository and allow `content/challenges.ts` and the five pedigree SVGs to be overwritten.
2. From the repository root, check and apply the narrowly scoped Flag 8 test update:

   ```powershell
   git apply --check patches/tests-content-answers-flag8.patch
   git apply patches/tests-content-answers-flag8.patch
   ```

3. Run the project checks:

   ```powershell
   npm run check:content
   npm test
   ```

## Scope

- Flag 5: explains exposed and unexposed attack rates in all five versions. Existing hints are unchanged.
- Flag 8: replaces the clinical-clue task with an inheritance-pattern task; adds a simple inheritance guide and ten disease examples labelled by inheritance type; updates all five pedigree images to show two parents and four actual children. No symptoms or unborn-child diamonds are shown. Half-filled symbols mean unaffected carriers and are used only where biologically appropriate.
- Flag 9: states explicitly that qualifying GC content is 40%–60%, inclusive. Existing hints and all other question text are unchanged.
- The test patch updates only the Flag 8 test block, not the full test file.

## Verification note

All five SVGs were rendered and XML-parsed; each shows four child symbols, and the Flag 8 content was checked for five versions, ten labelled disease examples, and no clinical clues. The Flag 5 and Flag 9 hint arrays were compared with the original and are unchanged. A full Vitest/build run was not possible in this environment because project dependencies were unavailable offline.
