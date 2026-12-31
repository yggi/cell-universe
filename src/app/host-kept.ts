// This computer's page kept in the library, from its Manage page (decisions 167 and 215).
import { hostWords, LOCAL_DRIVER, writePage } from '../core';
import { keep } from './changes.svelte';
import { HOST_PAGE_PATH } from './host-page';
import { now } from './session.svelte';

/** This computer's page kept in the library (decision 167): a page of driver `local`, its notes, roles said and tags shared by every machine. */
export async function keepHostPage() {
  await keep({
    say: 'Kept a page for this computer: its notes, roles and tags, shared by every machine the library is on.',
    write: [
      {
        path: HOST_PAGE_PATH,
        data: writePage({
          frontmatter: { kind: 'device', title: hostWords(), tags: [LOCAL_DRIVER.id], added: now(), driver: LOCAL_DRIVER.id },
          body: 'The computer the app runs on, whichever it is: what is written here is shared by every machine the library is on.\n',
        }),
      },
    ],
  });
}
