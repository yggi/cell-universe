/** cells' own Sequencer as its core, the pattern it is written with on its steps (cells v0.40.1's `processor-sequencer` vector). */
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

/**
 * What a channel's sequencer starts from on protocell, for its model alone: the same with nothing on its steps, as
 * yggi/microcell devices/protocell/tools/instruments.py @ 83706e0 writes it.
 */
export const EMPTY_SEQUENCER_CORE = SEQUENCER_CORE.replace(/free\(0\*&k.*\)$/m, 'free(~*&k?!16)')
  .replace(/free\(1 \.5!3.*\)$/m, 'free(1!16)')
  .replace('free(-24, -48..24)', 'free(0, -48..24)');
