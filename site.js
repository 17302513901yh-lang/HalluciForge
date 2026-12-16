"use strict";
const steps = {
  capture:["CAPTURE","Start with a claim you can test.","A map viewer sometimes pauses during tile changes. The proposed explanation: it requests the finer tile too late.","Evidence collected: none. Status: unverified."],
  plan:["PLAN","Define the result before you measure.","Compare the same camera path with prefetch off and on. Define success as lower time to a usable tile without exceeding the memory budget.","If waits do not improve, or the budget is exceeded, do not claim a win."],
  record:["RECORD","Save the measurement and its limits.","Illustrative run: the finer tile appeared after 180 ms without prefetch and 125 ms with prefetch. Record the route, repeat count, settings, and memory use with the measurements.","These numbers are fictional and their source is not authenticated."],
  assess:["ASSESS","Separate reported support from proof.","The fictional timing supports the idea on one route. It says nothing about worst-case stalls on unfamiliar layouts, and there is no recorded memory result here.","Next: repeat under the same conditions and add an independent memory measurement. Status: unverified."]
};
const buttons = [...document.querySelectorAll("[data-step]")];
const output = ["demo-label","demo-title","demo-copy","demo-signal"].map(id=>document.getElementById(id));
for (const button of buttons) {
  button.addEventListener("click", () => {
    const row = steps[button.dataset.step];
    if (!row) return;
    buttons.forEach(el => el.setAttribute("aria-pressed", String(el === button)));
    output.forEach((el,index) => { el.textContent = row[index]; });
  });
}
const copy = document.getElementById("copy-install"), result = document.getElementById("copy-result");
copy.addEventListener("click", async () => {
  const cmd = document.getElementById("install-cmd");
  try {
    await navigator.clipboard.writeText(cmd.textContent.trim());
    result.textContent = "Commands copied.";
  } catch {
    const selection = window.getSelection(), range = document.createRange();
    range.selectNodeContents(cmd);selection.removeAllRanges();selection.addRange(range);
    result.textContent = "Commands selected. Use Ctrl+C or your device's Copy action.";
  }
});
