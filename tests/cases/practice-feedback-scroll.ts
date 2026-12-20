import { feedbackScrollTarget } from "../../src/features/practice/hooks/feedbackScrollTarget";
import { assert } from "../support/assertions";

const row = { y: 180, height: 52 };
assert(feedbackScrollTarget(300, row, 600, 0) === null, "Fitting feedback leaves the page still");
assert(feedbackScrollTarget(400, row, 600, 32) === null, "An already visible action at the edge stays put");
assert(feedbackScrollTarget(400, row, 600, 20) === 32, "A clipped action needs only the remaining 12 pixels");
assert(feedbackScrollTarget(700, row, 600, 20) === 332, "An offscreen action aligns with the viewport bottom");
assert(feedbackScrollTarget(300, row, 600, 490) === 480, "An action clipped above aligns with the viewport top");
