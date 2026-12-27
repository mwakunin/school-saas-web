import { expect, it } from "vitest";

import { fakeApi } from "@/test/fake-api";

import { saveScores } from "./marks";
import { oneByOne } from "./one-by-one";
import { SESSION_CHANNEL } from "./session";

/** Somebody signs in on another tab, and this one has heard of it. */
async function signInElsewhere() {
  const [here, other] = [new BroadcastChannel(SESSION_CHANNEL), new BroadcastChannel(SESSION_CHANNEL)];
  const heard = new Promise(resolve => here.addEventListener("message", resolve));
  other.postMessage(null);
  await heard;
  here.close();
  other.close();
}

it("does nothing more once somebody else has signed in", async () => {
  const done: string[] = [];
  const job = oneByOne(["a", "b", "c"], async (one) => {
    done.push(one);
    if (one === "b")
      await signInElsewhere();
  }, () => {});
  await expect(job).rejects.toThrow(/signed in or out in another tab/);
  expect(done).toEqual(["a", "b"]);
  // Whoever it is now can start their own.
  await oneByOne(["d"], async one => done.push(one), () => {});
  expect(done).toEqual(["a", "b", "d"]);
});

it("saves no more marks once somebody else has signed in", async () => {
  const calls = fakeApi({
    "PUT /assessments/m/scores": async () => {
      await signInElsewhere();
      return { status: 200, body: { saved: 500, updated: 0 } };
    },
  });
  const all = Array.from({ length: 501 }, (_, at) => ({ enrollmentId: `e${at}`, isAbsent: true }));
  await expect(saveScores("m", all, () => {})).rejects.toThrow(/signed in or out in another tab/);
  expect(calls).toHaveLength(1);
});
