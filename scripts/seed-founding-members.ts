// scripts/seed-founding-members.ts
import { getDb } from '../server/utils/db'
import { seedFoundingMemberBadges } from '../server/utils/dkpGamification'

async function run() {
  console.log('👑 Generazione e assegnazione 100 Badge Unici Founding Member (#001-#100)...')
  const db = await getDb()
  if (!db) {
    console.error('❌ Database Neon non disponibile.')
    process.exit(1)
  }
  const result = await seedFoundingMemberBadges(db)
  console.log('✅ Risultato:', result)
  process.exit(0)
}

run().catch((err) => {
  console.error('❌ Errore:', err)
  process.exit(1)
})