import {describe, expect, it} from 'vitest';
import {load} from 'js-yaml';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';

import {yfmSchemaJson, yfmSchemaYaml} from './index';

const ajv = new Ajv({strict: false, allowUnionTypes: true});
addFormats(ajv);
const validate = ajv.compile(yfmSchemaJson);

describe('modification time configuration', () => {
    it.each([
        true,
        false,
        {},
        {enabled: true},
        {enabled: false},
        {timeoutSeconds: 90},
        {enabled: true, timeoutSeconds: 1},
        {timeoutSeconds: 2147483},
    ])('accepts mtimes: %j', (mtimes) => {
        expect(validate({mtimes})).toBe(true);
    });

    it.each([0, -1, 1.5, '90', true, null, 2147484])('rejects timeoutSeconds: %j', (value) => {
        expect(validate({mtimes: {timeoutSeconds: value}})).toBe(false);
    });

    it('rejects unknown fields and keeps the timeout specific to mtimes', () => {
        expect(validate({mtimes: {timeoutSecond: 90}})).toBe(false);
        expect(validate({vcsPath: {timeoutSeconds: 90}})).toBe(false);
    });
});

describe('SVG entity limit configuration', () => {
    it('keeps YAML and generated JSON in sync', () => {
        expect(load(yfmSchemaYaml)).toEqual(yfmSchemaJson);
    });
    it.each([{}, {svgMaxEntityCount: 0}, {svgMaxEntityCount: 1024}])('accepts %j', (content) => {
        expect(validate({content})).toBe(true);
    });
    it.each([-1, 1.5, '1024', true, null, 9007199254740992])('rejects %j', (svgMaxEntityCount) => {
        expect(validate({content: {svgMaxEntityCount}})).toBe(false);
    });
});

describe('external HTTP search configuration', () => {
    it('accepts an endpoint and public query options', () => {
        expect(
            validate({
                search: {
                    provider: 'external',
                    endpoint: 'https://search.example.test/query',
                    options: {version: 'v1', limit: 10, public: true},
                },
            }),
        ).toBe(true);
    });
    it.each([
        '',
        'ftp://search.example.test',
        '//search.example.test',
        'https://user:secret@search.example.test/query',
        '/query#fragment',
    ])('rejects unsupported endpoint %s', (endpoint) => {
        expect(validate({search: {provider: 'external', endpoint}})).toBe(false);
    });
    it('requires an endpoint unless search is disabled', () => {
        expect(validate({search: {provider: 'external'}})).toBe(false);
        expect(validate({search: {provider: 'external', enabled: false}})).toBe(true);
    });
    it.each([[], 'text', null, {nested: {}}, {list: ['v1']}])(
        'rejects invalid options %j',
        (options) => {
            expect(validate({search: {provider: 'external', endpoint: '/query', options}})).toBe(
                false,
            );
        },
    );
});
