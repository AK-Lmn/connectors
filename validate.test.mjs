import { test } from 'node:test';
import assert from 'node:assert/strict';
import { problems } from './validate.mjs';

const good = { service: 'x', origin: 'https://x.flisk.si', auth: 'none', capabilities: [{ id: 'a', title: 'A', does: 'Reads.', access: 'read', http: 'GET /a' }] };
const withAction = (change) => ({ ...good, capabilities: [{ ...good.capabilities[0], ...change }] });

test('a good file has no problems', () => assert.deepEqual(problems('x.json', good), []));
test('an action without access is refused', () => assert.equal(problems('x.json', withAction({ access: undefined })).length, 1));
test('a read action that changes things is refused', () => assert.equal(problems('x.json', withAction({ http: 'DELETE /a' })).length, 1));
test('an unknown auth is refused', () => assert.equal(problems('x.json', { ...good, auth: 'magic' }).length, 1));
test('a wrong file name is refused', () => assert.equal(problems('y.json', good).length, 1));
test('a GraphQL read may POST when it says so', () => assert.deepEqual(problems('x.json', withAction({ http: 'POST /graphql', graphql: true })), []));
test('a read that POSTs without graphql is refused', () => assert.equal(problems('x.json', withAction({ http: 'POST /a' })).length, 1));
test('linear-oauth is a known auth', () => assert.deepEqual(problems('x.json', { ...good, auth: 'linear-oauth' }), []));
test('a write is not labelled read', () => assert.equal(problems('x.json', withAction({ http: 'POST /a', graphql: true, access: 'write' })).length, 0));
test('a POST read needs graphql: true, a GET read does not', () => {
  assert.deepEqual(problems('x.json', withAction({ http: 'POST /storefront/graphql', graphql: true })), []);
  assert.equal(problems('x.json', withAction({ http: 'POST /storefront/graphql' })).length, 1);
  assert.deepEqual(problems('x.json', withAction({ http: 'GET /categories' })), []);
});
