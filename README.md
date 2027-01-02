<div align="center">

<h1><img src="assets/mergecrew.png" width="34" alt=""> MergeCrew</h1>

**A UniqueOSS workspace for live coding agents.**

Queue tasks, follow each agent and review its changes from VS Code or the browser.

[Website](https://uniqueoss.com) · [Releases](https://github.com/uniqueopensource/mergecrew/releases) · [Issues](https://github.com/uniqueopensource/mergecrew/issues)

[![Tests](https://github.com/uniqueopensource/mergecrew/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/uniqueopensource/mergecrew/actions/workflows/test.yml)
[![GitHub stars](https://img.shields.io/github/stars/uniqueopensource/mergecrew?logo=github&label=stars&color=F5B301)](https://github.com/uniqueopensource/mergecrew/stargazers)

</div>

**VS Code, on Windows, macOS and Linux**

```sh
code --install-extension uniqueoss.mergecrew
```

Queue tasks, follow each agent's progress, and review its proposed changes from VS Code or the browser. The browser dashboard and the extension use the same runner and agent board.

![MergeCrew workspace running inside the VS Code editor with three completed agents and the task composer](docs/media/v040-workspace-live-results.png)

## Start here: VS Code

1. Install [MergeCrew from the VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=uniqueoss.mergecrew) or [download the v0.5.0 VSIX](https://github.com/uniqueopensource/mergecrew/releases/download/v0.5.0/MergeCrew-0.5.0.vsix). Install **Node.js 20+** and **Git** on the runner computer.
2. Open a trusted Git project with at least one commit. In the Command Palette, choose **MergeCrew: Open Agent Board**. Under **Open your project**, click **Start local runner**. Keep its terminal open.
3. Choose a connection method below and click **Check connection**. In VS Code you can select **Remember this connection** to save the key for this workspace in VS Code secret storage.
4. When the provider is ready, click the green **Continue with agents** button. Choose the number of agents, enter a task and review the assignments before sending a batch.

| Connection method | What you need |
| --- | --- |
| Codex CLI sign-in | Install the CLI with `npm install -g @openai/codex` and run `codex login` on the runner. |
| Codex with an OpenAI API key | Install Codex CLI and paste your OpenAI API key in the masked field. The check verifies the CLI and reads the OpenAI model list. |
| OpenAI-compatible API or local model | Enter the full Chat Completions URL and model ID. Paste your provider key, or leave it blank for a local endpoint without authentication. The check sends a small test message and may use provider credit. |
| Runner’s current provider | Check the settings already configured on the runner. Remote runners use the provider configured on their own host. |

**Agent usage** shows provider turns and reported input/output tokens for this project and connection. Checks are excluded. Providers that omit token counts are marked accordingly. Account-wide balances and billing are available from your provider.

**Upgrading from a board with old provider fingerprints:** Connections already using the scrypt-based fingerprint keep their queues and usage totals. The runner no longer calculates the older fast fingerprint. If a task still waits for its original provider after you reconnect and verify the original key, copy its task details, cancel the queued row, reconnect, and submit a new task. The old board records stay on disk, but usage tied to an unmigrated fingerprint is not added to a new connection. Keep the board state file private.

Open **Settings → Connection setup** to switch providers or forget a saved key. Browser-entered keys stay in runner memory until you switch providers or stop the process.

[Watch the setup walkthrough and a completed agent task (MP4)](https://github.com/uniqueopensource/mergecrew/raw/refs/heads/main/docs/media/mergecrew-setup.mp4)

The runner clones the committed repository into a separate checkout for each task. It doesn't see uncommitted files, and it doesn't push, deploy, or merge changes into your project.

## Start here: browser or remote runner

The browser dashboard is built into the runner. It isn't a separate public server.

```bash
MERGECREW_REPO=/absolute/path/to/project npm start
```

In PowerShell:

```powershell
$env:MERGECREW_REPO = 'C:\path\to\project'
npm start
```

Open **http://127.0.0.1:8787** on the runner computer. To use the VS Code extension with a separately hosted runner, set **MergeCrew: Runner Url** and then **MergeCrew: Set Runner Token**. Use HTTPS and a private network or access controls for remote use. A separately hosted runner can keep working when you close VS Code, but not when its host goes offline.

## Create several agents from one prompt

1. In the composer, set **Agents** to the number you need. Try **3** first.
2. Write a goal, such as “Add CSV export to the sales dashboard,” and click **Send task**.
3. In **Review agent assignments**, edit the suggested implementation, test, and documentation work. Suggestions are starter text, not an automatically verified plan. If you enter exactly one line per selected agent, MergeCrew uses your lines instead. Larger crews leave additional slots for you to fill. A compatible model server also needs a different relative target file for each assignment.
4. Click **Queue 3 agents** (or your selected count). Only this confirmation creates the agents and starts available workers. The board numbers them automatically, starting after the last agent already present.
5. Open any agent to see its task and activity. After it completes, click **View diff**. MergeCrew does not merge the changes for you.

[See the three-agent assignment review in VS Code](docs/media/v040-workspace-agent-plan.png).

For example, you can assign one agent to implement the export, one to write tests, and one to update the documentation. Make file ownership explicit in each assignment. If tasks depend on one another, use **Options → Start after** when adding a single task; this controls run order, not integration.

## Work through a task

| What you want to do | Where to go |
| --- | --- |
| Create a crew from a goal | Set **Agents** in the composer, send the goal, and review the assignments before queueing. |\n| Paste an existing task list | Choose **Queue batch** and paste one task per line. Add up to 200 tasks in one batch. |
| Start B after A | Add B from **Options**, with A selected under **Start after**. This orders work only; it does not combine their changes. |
| Find Agent 125 | Enter **125** or **Agent 125** in search. Search also matches task text and file paths. |
| See every agent | Select **All agents** and **All rows**, or browse in pages of 12, 25, or 50. |
| Follow progress | Use the running or queued views. Open any row to see its activity and milestone. |
| Redirect work | Open an active agent and send a comment. It can be picked up on a follow-up turn. The activity log shows whether it was sent. |
| Review completed work | Open a completed agent and choose **View diff**. Read the summary and changed files, review the checkout, and apply only the changes you want. |
| Change the look | Open **Settings → Appearance** and choose Light, Dark, or Follow system. |

Progress reflects observed milestones: **0%** queued, **20%** checkout ready, **40%** provider accepted work, **60%** work or generated content received, **80%** collecting the result, and **100%** ready for your review. A result at 100% is not evidence that it passed tests or was merged.

## Use another model

The default **Codex CLI** adapter can make multi-file edits using its workspace sandbox. The **OpenAI-compatible Chat Completions** adapter is a narrower tool: it requests text for **one target file per agent** and does not execute generated code. It was tested against local llama.cpp with Qwen2.5-Coder-0.5B-Instruct. Not all providers expose the same API or behavior.

```bash
export MERGECREW_REPO=/absolute/path/to/project
export MERGECREW_MODEL_ENDPOINT=http://127.0.0.1:8080/v1/chat/completions
export MERGECREW_MODEL=your-model-id
npm start
```

Set `MERGECREW_MODEL_KEY` in the runner environment only when the endpoint requires it. In batch mode with this adapter, use **`relative/path.js | Task instructions`** on each line. Only point the runner at a provider authorized to receive your task and file content.

## Limits and troubleshooting

| Setting | What it controls |
| --- | --- |
| `MERGECREW_MAX_ACTIVE` | Active worker slots (1–100; defaults to 3). Start low for your model and machine. |
| `MERGECREW_STATE` | Board state. Point to a new file for a new board. Existing live boards load on v0.3. |
| `MERGECREW_WORKSPACES` | Location of separate checkouts and the reviewed source files. |
| `MERGECREW_TIMEOUT_MS` | Deadline per agent; default 10 minutes. |
| `MERGECREW_HOST`, `PORT`, `MERGECREW_TOKEN` | Address, port, and optional access token. A non-loopback address requires a strong token and should be behind HTTPS. |
| `MERGECREW_CODEX`, `MERGECREW_CODEX_MODEL` | Optional Codex executable and model overrides. |

The board tracks up to **500 agents per run**, not 500 workers at once. If the runner restarts, queued tasks can continue and work that was in flight is marked **Interrupted**. If an agent fails, open its row for the reason. If the runner won't connect, check the terminal, port, provider sign-in, and token. No workflow automatically changes your Git branch or deploys your project.

## Verify

`npm test` covers queue limits, dependencies, comments, cancellation, extension routing, and the model adapter. Unit tests use fixtures and do not incur model calls. Live proof for the redesigned dashboard is recorded separately below.

## Dashboard scale check: 125 live agents (v0.3)

The redesigned browser workspace queued **125 live agents** using Qwen2.5-Coder-0.5B-Instruct through a local llama.cpp endpoint. **All 125 jobs finished and all 125 output files matched the expected JSON**, with four active worker slots and zero failures. This took **35.1 seconds on the controlled sample**, not on a production codebase. The browser test also rendered all 125 rows at once, searched for Agent 125, opened its actual diff, and checked the dark theme at phone width.

[Live test report](docs/media/live-125-results.json) · [Reproducible browser test](test/live_125.py) · [Completed board](docs/media/live-125-finished.png) · [Mobile dark mode](docs/media/live-125-mobile-dark.png)

![MergeCrew with 125 live agents, including four active workers and 121 queued](docs/media/live-125-queue.png)

![Opening Agent 125 and reviewing its live-generated change](docs/media/live-125-agent-detail.png)

## Earlier live walkthrough (v0.2)

Three real agents used **Qwen2.5-Coder-0.5B-Instruct** through a local llama.cpp endpoint to build separate parts of the [CSV sample](docs/sample/README.md). Two workers were available; the third waited for Agent 1. The generated edits were reviewed, combined in a disposable checkout, and passed three sample tests. Reproduce the check with `node --test docs/sample/verified/csv.test.js`.

[Watch the screen recording (MP4)](docs/media/live-coding-agents.mp4)

**During the run:** numbered agents, colored milestone bars, and waiting tasks.

![Live MergeCrew board while the sample agents are running](docs/media/live-agents-running.png)

**After the run:** what each agent completed and the actual Git diff.

![Three completed agents and a generated diff](docs/media/live-agents-completed.png)

**In VS Code:** the installed MergeCrew extension connected to the same live runner.

![MergeCrew Agent Board inside cloud VS Code](docs/media/mergecrew-in-vscode.png)


## Earlier 100-agent run (v0.2)

**100 tasks finished and 100 outputs matched the expected JSON in 29.2 seconds**, using Qwen2.5-Coder-0.5B-Instruct on a local llama.cpp endpoint with **4 active workers**. Every agent wrote a separate file in its own checkout. These were small, controlled tasks for validating the queue and isolation, not a benchmark for 100 concurrent agents or a large production build.

[Read the test report](docs/media/live-100-results.json) · [See the v0.2 test script](https://github.com/uniqueopensource/mergecrew/blob/1380150a2ffe843c11ca29afdfdc0b76ecdb1537/test/live_100.py)

![100 agents queued with four running in the live board](docs/media/live-100-queue.png)

![All 100 live-agent tasks complete](docs/media/live-100-finished.png)

<!-- CONTRIBUTORS:START -->
<h2>Contributors <a href="https://github.com/uniqueopensource/mergecrew/graphs/contributors"><img src="https://raw.githubusercontent.com/uniqueopensource/mergecrew/main/.github/contributors/count.svg" alt="2" height="20" align="top"/></a></h2>
<p>
  <a href="https://github.com/KPhanindraReddy" title="KPhanindraReddy"><img src="https://raw.githubusercontent.com/uniqueopensource/mergecrew/main/.github/contributors/kphanindrareddy.svg" width="40" height="40" alt="KPhanindraReddy"/></a>
  <a href="https://github.com/claude" title="claude"><img src="https://raw.githubusercontent.com/uniqueopensource/mergecrew/main/.github/contributors/claude.svg" width="40" height="40" alt="claude"/></a>
</p>
<!-- CONTRIBUTORS:END -->
