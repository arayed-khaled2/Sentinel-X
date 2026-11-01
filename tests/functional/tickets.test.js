// tests/functional/tickets.test.js
// Tests des pages de tickets : liste, filtres, détail, export, recherche, commentaire.

const { createTestApp, loginAs, ADMIN, USER } = require('./helpers')

let app
let agent

beforeAll(async () => {
  jest.spyOn(console, 'log').mockImplementation(() => {})
  app = createTestApp().app
  agent = await loginAs(app, USER.email, USER.password)
})

describe('Liste des tickets', () => {
  test('GET /tickets affiche la liste', async () => {
    const res = await agent.get('/tickets')
    expect(res.status).toBe(200)
    expect(res.text).toContain('Network printer office 3 unreachable')
  })

  test('GET /tickets?status=open filtre par statut', async () => {
    const res = await agent.get('/tickets?status=open&priority=high&sort=priority&dir=asc')
    expect(res.status).toBe(200)
  })

  test('GET /tickets?view=mine affiche seulement mes tickets', async () => {
    const res = await agent.get('/tickets?view=mine')
    expect(res.status).toBe(200)
  })

  test('GET /tickets avec une colonne de tri inconnue renvoie une erreur 500', async () => {
    const res = await agent.get('/tickets?sort=colonne_inexistante')
    expect(res.status).toBe(500)
    expect(res.text).toBe('Internal server error')
  })
})

describe('Détail et export', () => {
  test('GET /tickets/1 affiche le ticket', async () => {
    const res = await agent.get('/tickets/1')
    expect(res.status).toBe(200)
    expect(res.text).toContain('Network printer office 3 unreachable')
  })

  test('GET /tickets/9999 renvoie 404', async () => {
    const res = await agent.get('/tickets/9999')
    expect(res.status).toBe(404)
  })

  test('GET /tickets/1/export télécharge un fichier texte', async () => {
    const res = await agent.get('/tickets/1/export')
    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toContain('text/plain')
    expect(res.headers['content-disposition']).toContain('ticket-1.txt')
    expect(res.text).toContain('TICKET #1')
  })

  test('GET /tickets/9999/export renvoie 404', async () => {
    const res = await agent.get('/tickets/9999/export')
    expect(res.status).toBe(404)
  })
})

describe('Recherche et commentaires', () => {
  test('POST /tickets/search trouve les tickets correspondants', async () => {
    const res = await agent.post('/tickets/search').type('form').send({ search: 'printer' })
    expect(res.status).toBe(200)
    expect(res.text).toContain('Network printer office 3 unreachable')
  })

  test('POST /tickets/1/comment ajoute un commentaire', async () => {
    const res = await agent.post('/tickets/1/comment').type('form').send({ content: 'Commentaire de test' })
    expect(res.status).toBe(302)
    expect(res.headers.location).toBe('/tickets/1')

    const page = await agent.get('/tickets/1')
    expect(page.text).toContain('Commentaire de test')
  })
})

describe('Accès admin', () => {
  test('un utilisateur normal reçoit 403 sur /admin', async () => {
    const res = await agent.get('/admin')
    expect(res.status).toBe(403)
  })

  test('un admin voit la liste des utilisateurs', async () => {
    const admin = await loginAs(app, ADMIN.email, ADMIN.password)
    const res = await admin.get('/admin')
    expect(res.status).toBe(200)
    expect(res.text).toContain('jdupont@supportdesk.local')
  })

  test('POST /admin/fetch avec une URL invalide affiche une erreur', async () => {
    const admin = await loginAs(app, ADMIN.email, ADMIN.password)
    const res = await admin.post('/admin/fetch').type('form').send({ url: 'pas-une-url' })
    expect(res.status).toBe(200)
    expect(res.text).toContain('Erreur')
  })
})