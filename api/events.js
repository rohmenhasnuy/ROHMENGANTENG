import { denganFirebase, fasadRef, reply } from './_fasad.js'

/** 100 kejadian terakhir, terbaru lebih dulu. */
export default {
  async fetch(request) {
    if (request.method !== 'GET') return reply({ error: 'Gunakan GET' }, 405)
    return denganFirebase(async () => {
      const snap = await fasadRef().child('events').orderByKey().limitToLast(100).get()
      const rows = Object.entries(snap.val() ?? {}).map(([id, e]) => ({ id, ...e }))
      return reply(rows.sort((a, b) => b.ts - a.ts || b.id.localeCompare(a.id)))
    })
  },
}
