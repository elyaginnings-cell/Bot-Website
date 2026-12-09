import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../server-builder.js", import.meta.url), "utf8");
const styles = await readFile(new URL("../server-builder.css", import.meta.url), "utf8");

test("long-wait chess popup wraps initial and follow-up question generation", () => {
  assert.match(source, /runWithWaitPuzzle\(\s*\(\)\s*=>\s*retryTemporaryRequest\(\s*\(\)\s*=>\s*api\("question"/);
});

test("long-wait chess popup wraps server-plan generation", () => {
  assert.match(source, /runWithWaitPuzzle\(\s*\(\)\s*=>\s*retryTemporaryRequest\(\s*\(\)\s*=>\s*api\("plan"/);
});

test("waiting puzzle appears after 30 seconds and closes when its request settles", () => {
  assert.match(source, /WAIT_PUZZLE_DELAY_MS\s*=\s*30000/);
  assert.match(source, /clearTimeout\(/);
  assert.match(source, /hideWaitPuzzle\(/);
  assert.match(styles, /\.sb-wait-puzzle/);
});

test("chess puzzle is interactive and does not cancel the AI request", () => {
  assert.match(source, /data-puzzle-square/);
  assert.match(source, /puzzleSolution/);
  assert.match(source, /window\.setTimeout/);
  assert.doesNotMatch(source, /AbortController/);
});

test("puzzle controls stay usable while the builder is busy and puzzles rotate between waits", () => {
  assert.match(source, /data-keep-enabled data-action="puzzle-close"/);
  assert.match(source, /data-keep-enabled data-action="puzzle-next"/);
  assert.match(source, /waitPuzzleHasAppeared/);
});

test("temporary provider outages retry without a fixed attempt limit", () => {
  assert.match(source, /async function retryTemporaryRequest\(/);
  assert.match(source, /while \(true\)/);
  assert.doesNotMatch(source, /MAX_AUTOMATIC_REQUEST_CYCLES/);
  assert.match(source, /AI provider is temporarily unavailable\. Retrying automatically/);
});

test("automatic browser retries wait a full minute after every transient failure", () => {
  assert.match(source, /AUTOMATIC_RETRY_DELAYS_MS\s*=\s*\[60000\]/);
  assert.match(source, /Math\.min\(attempt - 1, AUTOMATIC_RETRY_DELAYS_MS\.length - 1\)/);
});

test("chess popup displays an elapsed timer while the request continues", () => {
  assert.match(source, /id="sb-wait-elapsed"/);
  assert.match(source, /function updateWaitElapsed\(/);
  assert.match(source, /window\.setInterval\(updateWaitElapsed, 1000\)/);
  assert.match(source, /window\.clearInterval\(waitPuzzleElapsedTimer\)/);
  assert.match(styles, /\.sb-wait-elapsed/);
});

test("chess break loads a large pool of advanced multi-move puzzles", () => {
  assert.match(source, /chess\.mauriulloa\.com\/v1\/puzzles/);
  assert.match(source, /ratingMin=1800&ratingMax=2600/);
  assert.match(source, /function parsePuzzleFen\(/);
  assert.match(source, /puzzleSolutionMoves/);
  assert.match(source, /function applyPuzzleMove\(/);
  assert.match(source, /puzzleLoading = false;[\\s\\S]*?renderPuzzleBoard\\(\\);/);\n  assert.match(source, /function pieceColor\(/);
  assert.match(source, /puzzleOrientation = puzzle\.solverColor/);
  assert.match(source, /const CHESS_PUZZLES = \[([\s\S]*?)\];/);
  assert.match(source, /CHESS_PUZZLES\.length < 8/);
  assert.match(source, /data-puzzle-coordinate/);
});
