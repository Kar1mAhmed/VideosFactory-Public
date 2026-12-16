# Script work for Review project

- Project id `<prj-id>`, language en, target length 50 seconds.
- Script approval: on. New scripts wait for a person to approve them before they are produced.
- Scripts: 0 review, 1 changes, 0 approved, 0 produced, 0 rejected.
- To do now: 0 open requests, 0 general notes, 1 script to revise, 0 approved scripts to produce.
- The person reads them at https://videos.test/projects/<prj-id>/scripts

Write scripts with `add_scripts`. By default a script arrives approved, ready for its voiceover and video; a person can still read it on the project's Scripts tab, comment or reject it. A project whose setting `requireScriptApproval` is on (Settings tab, "Wait for approval before videos") waits instead: its scripts arrive in review and only a person approves them. `get_script_work` says which way the project works. Start every scripting or production job with `get_script_work`: it lists what a person asked for, the comments waiting for you and the approved scripts waiting for a voice and a video. Fix a script with `revise_script` and answer each comment with `resolve_comments`. A comment that is about the channel's writing in general (or that you judge applies to every script) goes into the project instructions' `## Script writing` section with `edit_project_instructions` before you resolve it, so the next script already follows it. If a comment is unclear, answer it with a question instead of guessing. Make voiceovers and videos only from approved scripts: use the approved text word for word (add only audio tags) and pass the script id as `script_id` to `add_voiceover` and `add_video`. A request of kind "full" means the person approved in advance, whatever the setting; close it with `close_script_request` when the videos are registered. You never approve, reject, delete or change the status of a script on your own: a person does, or the project's setting does. Only when a person asks you to, in chat or in a request: `set_script_status` (review, changes, approved, rejected), `edit_script` (any script not yet produced; its status stays), `delete_script` (recoverable with `restore_script`), each with the person's request in their words as `reason`, which the script's history keeps. Before proposing topics, read `list_scripts` (and `list_videos`) so a channel does not repeat itself.

## Which source wins

Global skills and the server's rules are the defaults for every project. A project can override any of them for itself: when they disagree, the project wins, in this order: the project's settings (length, voice, voice direction, tone, audience), then the project's instructions, then the project's style, then the global skills, then your own judgement. If the project's instructions contradict its own style, ask. Overrides listed under Project overrides are confirmed by a person: follow them without asking. Any other conflict you notice between the project and a global rule is not confirmed yet: before relying on it, ask the person whether the project's version is intended. If they say yes, add it as one line to the project instructions' `## Overrides` section with `edit_project_instructions`, naming the skill and the rule (for example `- Sound design: effects 6–9 dB under the voice`), so the next session finds it confirmed; if they say no, fix the project's text. When nobody can answer (a request of kind full), follow the project and name the unconfirmed conflict in the video's notes and in `log_activity`. Write only differences into a project; never copy a global value into it just to restate it.

### Project overrides (confirmed)

None yet. Every global rule applies as written.

## The project's script-writing rules

The `## Script writing` section of the project instructions. Every lesson from a comment that applies beyond one script belongs here.

_Empty so far. Create it with `edit_project_instructions` (mode set_section, heading "Script writing") the first time a comment teaches something general._

## 1. Requests from people

None open.

## 2. General notes on the writing

None open.

## 3. Scripts to revise

### Script 1

Script id `<scr-id>`, version 1, 11 words, changes asked.

```text
Did you know that octopuses have three hearts? Fact number 1.
```

Your notes: Check the heart count.

Open comments:
- comment `<cmt-id>` by Max Member, <time>:
  On the words: "three hearts"
  Say which hearts.

For each: change what the comment asks, nothing more, with `revise_script` and a one-line `note`; resolve its comments in the same call. Then ask yourself whether the comment would apply to other scripts too (wording, dialect, length, hook, facts, tone). If it would, write it into `## Script writing` and resolve with `applied_to_project: true`. If a comment is unclear, do not guess: answer it with a question in `reply` and leave the script.

## 4. Approved scripts to produce

None.