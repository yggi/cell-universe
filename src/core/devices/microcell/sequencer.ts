/**
 * cells' own Sequencer as protocell's firmware holds it, for its model alone: its core, decoded from
 * yggi/microcell devices/protocell/src/instruments.h @ b1e7401 (cells v0.40.1's `processor-sequencer` vector).
 */
export const SEQUENCER_CORE = `&keys from (&in, &inLevel, &bar)
&bar meter("*-+-") step=&a swing=16n:free(.5, .5..1)
&a step=2
&in step=pulse/4 [0,4,7] [-3,0,4] [-7,-3,0,5] [-5,-1,2]
&inLevel map=amp step=pulse/4 1 .6 .8 .6
&b step=pulse*free(4, 1..8) 0
&c over=&in gaps hold step=&in 0
&d step=&b free(.5!16)
&e step=&b free(0!16)
&f loop=261.6255653005986 cc74=&d cc71=&e cc91=&e
&g [(&c + &i + &h) * &j * &f]
&h free(-24, -48..24)
&i step=&b legato=&d chance=&e free(0*&k?!2 12*&k? 0*&k? 3*&k? ~ 7*&k? 0*&k?!2 12*&k? ~ 10*&k? 0*&k? 7*&k? 12*&k? 3*&k?)
&j map=amp step=&b free(1 .5!3 1 .5!3 1 .5!3 1 .5!3)
&k step=&b free(1!16)
&keys map=midi [&g * &inLevel]`;
