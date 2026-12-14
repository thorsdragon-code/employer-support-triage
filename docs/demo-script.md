# Demo and transcript

[Watch the silent demo (GIF)](assets/demo.gif) · [Download the original MP4](assets/walkthrough.mp4) · [Successful review](assets/review.png) · [Failed lookup](assets/timeout.png)

## Accessible transcript of the recorded walkthrough

The header reads **Offline fixture mode**. T01 reports a job ad that disappeared after payment. The reviewer runs triage. Both tools succeed. The record shows an unpublished job and a settled charge. The reviewer opens the approved policy wording, then approves the Job Posting Support draft locally. The status changes to **Approved locally**.

The reviewer selects T05. A posting is missing and there may be a duplicate charge. The account lookup times out. The screen shows **Manual Review** and asks the reviewer to verify the posting and payment records. There is no draft. The reviewer opens the original ticket and selects **Escalate**. The status becomes **Escalated**. Nothing is sent.

## 60-second narrated recording plan

Run `npm ci` and `npm start` in the repository. Open [the local app](http://127.0.0.1:3000) with T01 selected. Frame the browser content and keep the mode visible. Hide unrelated tabs, credentials, notifications and the terminal. Use Tab and Enter or click the controls.

| Time | Show | Suggested narration |
| --- | --- | --- |
| 0–8 s | Point to the mode and T01 | “This is a synthetic Client Success workflow. Offline fixture mode replays proposals so anyone can check the controls without a model key.” |
| 8–20 s | Run T01 and point to the two account facts | “An employer paid and their job disappeared. The account shows a settled payment and an unpublished posting. The evidence doesn't tell us why it disappeared.” |
| 20–32 s | Expand the SOP, read the draft and approve | “The server checks the source IDs and builds a Job Posting Support reply from approved wording. I can request revision, escalate, or approve locally. No message goes out.” |
| 32–45 s | Select T05 and run again | “Now there's a missing posting and a possible duplicate charge. The lookup timed out. The assistant withholds a draft instead of guessing which team owns it.” |
| 45–54 s | Expand Original ticket and select Escalate | “Manual Review keeps the original request and explains what to verify. The trace records my local decision.” |
| 54–60 s | Return to the mode and status | “The next measurement is a timed comparison of manual and assisted review on matched synthetic cases.” |

## Add a narrated Loom or replace the GIF

After recording, check the Loom viewer link while signed out. Replace only the destination of the first walkthrough link in [README.md](../README.md) with that exact share link, change its label to “Watch the narrated demo” and update this transcript for what was actually said. Keep the local MP4 as a fallback.

The GIF is a smaller, lower-frame-rate copy of the recorded app session. To replace it, save your new capture at `docs/assets/demo.gif`, update the duration in the README and revise the transcript to match. Keep the still image for readers who prefer less motion. Verify the rendered media while signed out.
