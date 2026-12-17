---
'@xchainjs/xchain-thorchain-query': patch
---

`estimateThorname` leaves the expiry out of update memos again. THORNode extends an existing THORName by the RUNE paid and rejects an update whose memo expiry is above the current one ("cannot artificially inflate expire block height"), so extending updates failed on chain.
