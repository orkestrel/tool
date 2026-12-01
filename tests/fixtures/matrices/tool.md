# Tool

How `Tool` and `ToolManager` resolve registration, replacement, removal, clearing, destruction, validation, and cancellation across `active` and `destroyed` lifecycle states.

## Reading

- Each row is one rule evaluated over flat subject fields `{ from, event, registered, call, signal, validation, handler }`.
- Blank condition cells impose no restriction on that column; `|` matches any listed scalar.
- Every active row concludes `to`, `publication`, `registry`, `outcome`, and `errorCode`.
- All active rows hold against today's `Tool` and `ToolManager` implementations with zero pairwise conflicts.

## Axes

| column      | part      | from                                                                                                       |
| ----------- | --------- | ---------------------------------------------------------------------------------------------------------- |
| from        | condition | `ToolManager.emitter.destroyed` prior to the operation (`active` or `destroyed`)                           |
| event       | condition | Public operation invoked (`add`, `remove`, `clear`, `destroy`, `execute`)                                  |
| registered  | condition | Whether the target tool name is stored (`absent` or `present`)                                             |
| call        | condition | Call shape entering `execute` (`valid` or `malformed`)                                                     |
| signal      | condition | Execution `AbortSignal` state before handler entry (`live`, `aborted`, or `timedOut`)                      |
| validation  | condition | `Tool` validation outcome (`accepted`, `schema`, or `arguments`)                                           |
| handler     | condition | Tool handler behavior (`succeeds` or `throws`)                                                             |
| to          | outcome   | `ToolManager.emitter.destroyed` after the operation (`active` or `destroyed`)                              |
| publication | outcome   | Synchronous emitter event sequence (`add`, `replace`, `remove`, `clear`, or `"none"`)                      |
| registry    | outcome   | Tool inventory mutation (`stored`, `removed`, `cleared`, or `unchanged`)                                   |
| outcome     | outcome   | Execution result verdict (`ok`, `refused`, or `unused`)                                                    |
| errorCode   | outcome   | Execution refusal cause (`malformed`, `missing`, `aborted`, `schema`, `arguments`, `handler`, or `"none"`) |

## Transitions and rules

| id      | from      | event            | registered | call      | signal              | validation | handler  | to        | publication | registry  | outcome | errorCode | why                                                                                                          | state | today |
| ------- | --------- | ---------------- | ---------- | --------- | ------------------- | ---------- | -------- | --------- | ----------- | --------- | ------- | --------- | ------------------------------------------------------------------------------------------------------------ | ----- | ----- |
| tool-1  | active    | add              | absent     |           |                     |            |          | active    | add         | stored    | unused  | "none"    | Adding an absent tool on an active manager stores it and publishes add.                                      | holds |       |
| tool-2  | active    | add              | present    |           |                     |            |          | active    | replace     | stored    | unused  | "none"    | Adding over a present tool on an active manager stores the replacement and publishes remove then add.        | holds |       |
| tool-3  | active    | remove           | absent     |           |                     |            |          | active    | "none"      | unchanged | unused  | "none"    | Removing an absent tool on an active manager leaves the map unchanged and publishes nothing.                 | holds |       |
| tool-4  | active    | remove           | present    |           |                     |            |          | active    | remove      | removed   | unused  | "none"    | Removing a present tool on an active manager deletes it and publishes remove.                                | holds |       |
| tool-5  | active    | clear            |            |           |                     |            |          | active    | clear       | cleared   | unused  | "none"    | Clearing an active manager empties all stored tools and publishes clear.                                     | holds |       |
| tool-6  | active    | destroy          |            |           |                     |            |          | destroyed | clear       | cleared   | unused  | "none"    | Calling destroy on an active manager clears tools, publishes clear, and closes the emitter.                  | holds |       |
| tool-7  | destroyed | add              |            |           |                     |            |          | destroyed | "none"      | stored    | unused  | "none"    | Adding on a destroyed manager still updates the stored tool map while publishing nothing.                    | holds |       |
| tool-8  | destroyed | remove           | absent     |           |                     |            |          | destroyed | "none"      | unchanged | unused  | "none"    | Removing an absent tool on a destroyed manager leaves the map unchanged and publishes nothing.               | holds |       |
| tool-9  | destroyed | remove           | present    |           |                     |            |          | destroyed | "none"      | removed   | unused  | "none"    | Removing a present tool on a destroyed manager deletes it from the map while publishing nothing.             | holds |       |
| tool-10 | destroyed | clear \| destroy |            |           |                     |            |          | destroyed | "none"      | cleared   | unused  | "none"    | Calling clear or destroy on a destroyed manager keeps the map empty and publishes nothing.                   | holds |       |
| tool-11 | active    | execute          |            | malformed |                     |            |          | active    | "none"      | unchanged | refused | malformed | Executing a malformed call on an active manager refuses before lookup without touching the registry.         | holds |       |
| tool-12 | destroyed | execute          |            | malformed |                     |            |          | destroyed | "none"      | unchanged | refused | malformed | Executing a malformed call on a destroyed manager refuses before lookup without touching the registry.       | holds |       |
| tool-13 | active    | execute          | absent     | valid     |                     |            |          | active    | "none"      | unchanged | refused | missing   | Executing an absent tool name on an active manager refuses as missing.                                       | holds |       |
| tool-14 | destroyed | execute          | absent     | valid     |                     |            |          | destroyed | "none"      | unchanged | refused | missing   | Executing an absent tool name on a destroyed manager refuses as missing.                                     | holds |       |
| tool-15 | active    | execute          | present    | valid     | aborted \| timedOut |            |          | active    | "none"      | unchanged | refused | aborted   | Executing a present tool with an aborted or timedOut signal refuses before handler entry on an active run.   | holds |       |
| tool-16 | destroyed | execute          | present    | valid     | aborted \| timedOut |            |          | destroyed | "none"      | unchanged | refused | aborted   | Executing a present tool with an aborted or timedOut signal refuses before handler entry on a destroyed run. | holds |       |
| tool-17 | active    | execute          | present    | valid     | live                | schema     |          | active    | "none"      | unchanged | refused | schema    | Executing a tool whose parameters schema fails compilation refuses as schema on an active manager.           | holds |       |
| tool-18 | destroyed | execute          | present    | valid     | live                | schema     |          | destroyed | "none"      | unchanged | refused | schema    | Executing a tool whose parameters schema fails compilation refuses as schema on a destroyed manager.         | holds |       |
| tool-19 | active    | execute          | present    | valid     | live                | arguments  |          | active    | "none"      | unchanged | refused | arguments | Executing a tool whose arguments fail validation refuses as arguments on an active manager.                  | holds |       |
| tool-20 | destroyed | execute          | present    | valid     | live                | arguments  |          | destroyed | "none"      | unchanged | refused | arguments | Executing a tool whose arguments fail validation refuses as arguments on a destroyed manager.                | holds |       |
| tool-21 | active    | execute          | present    | valid     | live                | accepted   | throws   | active    | "none"      | unchanged | refused | handler   | Executing a tool whose handler throws isolates the failure into a refused result on an active manager.       | holds |       |
| tool-22 | destroyed | execute          | present    | valid     | live                | accepted   | throws   | destroyed | "none"      | unchanged | refused | handler   | Executing a tool whose handler throws isolates the failure into a refused result on a destroyed manager.     | holds |       |
| tool-23 | active    | execute          | present    | valid     | live                | accepted   | succeeds | active    | "none"      | unchanged | ok      | "none"    | Executing a valid present tool with live signal, accepted arguments, and succeeding handler returns ok.      | holds |       |
| tool-24 | destroyed | execute          | present    | valid     | live                | accepted   | succeeds | destroyed | "none"      | unchanged | ok      | "none"    | Executing a valid present tool on a destroyed manager still resolves ok when arguments and handler succeed.  | holds |       |
