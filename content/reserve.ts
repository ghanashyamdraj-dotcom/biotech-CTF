import 'server-only' // keeps this file out of the browser - do not remove this line
import type { Challenge } from '@/lib/types'

/**
 * RESERVE QUESTION - not shown to teams.
 *
 * This challenge is deliberately NOT in content/challenges.ts, so the event shows exactly 10 flags.
 * If one of the ten has to be replaced mid-event, copy the block below into the `challenges` list in
 * content/challenges.ts (remove or rename the one you drop, and give this one that question's `order`).
 * It has a single version (no `variants`): every team would get the same text. It is checked by the test-suite either way.
 */
export const reserveChallenge: Challenge = {
  id: "bioinformatics-archive",
  order: 11,
  title: "The Bioinformatics Archive",
  domain: "Bioinformatics",
  difficulty: "Medium",
  points: 200,
  story: [
    "Five researchers each need a different kind of biological information. Below are **ten database entries** - but only five of them are the right match for a researcher. Five entries are **fictional decoys** that look useful but miss the exact requirement.",
    "",
    "**Your mission:** match every researcher (R1 to R5) with the one correct database. Each correct database is used exactly once.",
    "",
    "**Flag format:** `FLAG{R1_X_R2_X_R3_X_R4_X_R5_X}` - replace each X with the letter of the database you chose for that researcher.",
  ],
  data: [
    "DATABASE ENTRIES",
    "",
    "A  ProtoList (fictional)",
    "   Lists protein names and IDs only. It holds no functional annotation.",
    "B  PDB",
    "   Experimentally determined 3-D structures of proteins and nucleic acids.",
    "C  SeqLine (fictional)",
    "   Short nucleotide strings stored without any feature annotation.",
    "D  UniProt",
    "   Protein sequences with curated functional annotation.",
    "E  ReadVault (fictional)",
    "   Assembled genome sequences only. It holds no raw reads.",
    "F  KEGG",
    "   Curated biological pathway maps (metabolism, signalling, disease).",
    "G  NetMap Draft (fictional)",
    "   Uncurated network sketches drawn and uploaded by users.",
    "H  GenBank",
    "   Annotated nucleotide sequence records.",
    "I  ShapeDB (fictional)",
    "   Computer-predicted protein models. None are experimentally determined.",
    "J  SRA",
    "   Raw high-throughput sequencing reads straight from the sequencers.",
    "",
    "RESEARCHER REQUESTS",
    "",
    "R1  Dr. Rao wants the raw sequencing reads from a published run, to re-analyse them himself.",
    "R2  Dr. Iyer needs an experimentally determined 3-D structure of an enzyme to study its active site.",
    "R3  Dr. Menon needs an annotated nucleotide sequence record, with gene features marked, for a cloned gene.",
    "R4  Dr. Nair needs a curated pathway map showing how the steps of a metabolic pathway connect.",
    "R5  Dr. Shah wants the curated functional annotation of a protein he is studying.",
  ],
  match: "text",
  answers: ["FLAG{R1_J_R2_B_R3_H_R4_F_R5_D}", "R1_J_R2_B_R3_H_R4_F_R5_D"],
  maxWrongAttempts: 3,
  hints: [
    "Read each request carefully and decide what kind of data it asks for: raw reads, a 3-D structure, an annotated nucleotide record, a pathway map, or a protein annotation.",
    "Match the type of data to the database that stores exactly that. Every fictional entry is a near miss of a real one (for example 'assembled only', 'predicted only', 'names only'), so read the descriptions to the end.",
    "The matches are R1 → J, R2 → B, R3 → H, R4 → F, R5 → D. The flag is `FLAG{R1_J_R2_B_R3_H_R4_F_R5_D}`.",
  ],
}
