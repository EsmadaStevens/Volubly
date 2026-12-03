import { describe, it, beforeEach, afterAll } from 'vitest'
import { doc, setDoc, updateDoc } from 'firebase/firestore'
import { userADb, adminDb, clearData, teardown, assertFails, assertSucceeds } from './helpers.js'

/*
 * publicProfiles/{uid} is the only identity other people see. The rules check the shape of the name
 * as well as the client does: 3 to 20 letters, digits and underscores. The reserved-name list
 * (admin, moderator, ...) is NOT in the rules: it is a client-side check only.
 */
const profile = (username: string) => ({ username, avatarSeed: 'a1b2c3d4e5f6' })

beforeEach(clearData)
afterAll(teardown)

describe('publicProfiles: username format on create', () => {
  it('a valid name is accepted', async () => {
    const db = await userADb()
    await assertSucceeds(setDoc(doc(db, 'publicProfiles', 'userA'), profile('Valid_Name1')))
  })

  it('the shortest and the longest allowed names are accepted', async () => {
    const db = await userADb()
    await assertSucceeds(setDoc(doc(db, 'publicProfiles', 'userA'), profile('abc')))
    await clearData()
    await assertSucceeds(setDoc(doc(db, 'publicProfiles', 'userA'), profile('a'.repeat(20))))
  })

  it('a 2-character name is refused', async () => {
    const db = await userADb()
    await assertFails(setDoc(doc(db, 'publicProfiles', 'userA'), profile('ab')))
  })

  it('a 21-character name is refused', async () => {
    const db = await userADb()
    await assertFails(setDoc(doc(db, 'publicProfiles', 'userA'), profile('a'.repeat(21))))
  })

  it('a name with a space or a symbol is refused', async () => {
    const db = await userADb()
    await assertFails(setDoc(doc(db, 'publicProfiles', 'userA'), profile('bad name!')))
    await assertFails(setDoc(doc(db, 'publicProfiles', 'userA'), profile('bad name')))
    await assertFails(setDoc(doc(db, 'publicProfiles', 'userA'), profile('see_www.x.com')))
  })

  it('a valid name with an extra field is still refused (control for the shape rule)', async () => {
    const db = await userADb()
    await assertFails(setDoc(doc(db, 'publicProfiles', 'userA'), { ...profile('Valid_Name1'), age: 12 }))
  })
})

describe('publicProfiles: username format on update', () => {
  beforeEach(async () => {
    const admin = await adminDb()
    await setDoc(doc(admin, 'publicProfiles', 'userA'), profile('Original_1'))
  })

  it('changing to another valid name is accepted', async () => {
    const db = await userADb()
    await assertSucceeds(updateDoc(doc(db, 'publicProfiles', 'userA'), { username: 'Second_Name' }))
  })

  it('changing to "ab", a 21-character name or "bad name!" is refused', async () => {
    const db = await userADb()
    await assertFails(updateDoc(doc(db, 'publicProfiles', 'userA'), { username: 'ab' }))
    await assertFails(updateDoc(doc(db, 'publicProfiles', 'userA'), { username: 'a'.repeat(21) }))
    await assertFails(updateDoc(doc(db, 'publicProfiles', 'userA'), { username: 'bad name!' }))
  })

  it('changing only the avatar keeps the valid name and is accepted', async () => {
    const db = await userADb()
    await assertSucceeds(updateDoc(doc(db, 'publicProfiles', 'userA'), { avatarSeed: 'f6e5d4c3b2a1' }))
  })
})
