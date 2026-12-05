---
title: Two notes
tags: [sketch]
---

```cells
&tempo step=90bpm
&bar meter("4/4") step=&tempo
&tune step=4n 0 4
&v s=sine loop=C4
&out postgain=.251 loop=SAMPLE_RATE map=sample [&tune * &v * .3]
```
