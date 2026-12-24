import {describe, expect, it} from 'vitest';
import {load} from 'js-yaml';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';

import * as schemas from './index';

const SCHEMAS = [
    'buildManifestSchema',
    'frontmatterSchema',
    'leadingSchema',
    'pageConstructorSchema',
    'presetsSchema',
    'redirectsSchema',
    'themeSchema',
    'tocSchema',
    'yfmSchema',
    'yfmlintSchema',
] as const;

describe('exports', () => {
    it.each(SCHEMAS)('%s exports json object and yaml string', (name) => {
        const json = schemas[`${name}Json`] as Record<string, unknown>;
        const yaml = schemas[`${name}Yaml`] as unknown as string;

        expect(json).toBeTypeOf('object');
        expect(Object.keys(json).length).toBeGreaterThan(0);
        expect(yaml).toBeTypeOf('string');
        expect(load(yaml)).toEqual(json);
    });
});

describe('schema validity (ajv)', () => {
    const COMPILABLE = SCHEMAS.filter((name) => name !== 'pageConstructorSchema');

    it.each(COMPILABLE)('compiles %s with ajv', (name) => {
        const ajv = new Ajv({strict: false, allowUnionTypes: true});
        addFormats(ajv);

        expect(() => ajv.compile(schemas[`${name}Json`])).not.toThrow();
    });
});

describe('yfm interface.markdownActions', () => {
    const ajv = new Ajv({strict: false, allowUnionTypes: true});
    const validate = ajv.compile(schemas.yfmSchemaJson);

    it.each(['visible', 'dropdown', 'none'])('accepts %s', (markdownActions) => {
        expect(validate({interface: {markdownActions}})).toBe(true);
    });

    it('rejects unsupported modes', () => {
        expect(validate({interface: {markdownActions: 'hidden'}})).toBe(false);
    });
});

describe('yfm ai.mdCompanions', () => {
    const ajv = new Ajv({strict: false, allowUnionTypes: true});
    const validate = ajv.compile(schemas.yfmSchemaJson);

    it('accepts a boolean value', () => {
        expect(validate({ai: {mdCompanions: true}})).toBe(true);
        expect(validate({ai: {mdCompanions: false}})).toBe(true);
    });

    it('rejects non-boolean values', () => {
        expect(validate({ai: {mdCompanions: 'true'}})).toBe(false);
    });

    it('rejects the unreleased root-level name', () => {
        expect(validate({companions: true})).toBe(false);
    });
});

describe('yfm docs-viewer.versions', () => {
    const ajv = new Ajv({strict: false, allowUnionTypes: true});
    const validate = ajv.compile(schemas.yfmSchemaJson);

    it('accepts enabled, trunk and name', () => {
        expect(
            validate({'docs-viewer': {versions: {enabled: true, trunk: 'main', name: 'v1'}}}),
        ).toBe(true);
    });

    it('rejects unknown fields inside versions', () => {
        expect(validate({'docs-viewer': {versions: {enabled: true, latest: 'v1'}}})).toBe(false);
    });

    it('rejects wrong field types', () => {
        expect(validate({'docs-viewer': {versions: {enabled: 'yes'}}})).toBe(false);
    });

    it('rejects empty trunk and name', () => {
        expect(validate({'docs-viewer': {versions: {enabled: true, trunk: ''}}})).toBe(false);
        expect(validate({'docs-viewer': {versions: {enabled: true, name: ''}}})).toBe(false);
    });
});

describe('toc page visibility', () => {
    const ajv = new Ajv({strict: false, allowUnionTypes: true});
    addFormats(ajv);
    const validate = ajv.compile(schemas.tocSchemaJson);

    it('accepts agent at root, on nested items, and on an include', () => {
        expect(
            validate({
                visibility: 'agent',
                items: [
                    {name: 'Agent', visibility: 'agent', href: 'agent.md'},
                    {visibility: 'agent', include: {path: 'agent/toc.yaml', mode: 'link'}},
                ],
            }),
        ).toBe(true);
    });

    it.each(['agents', 'human', true, null, [], {}])(
        'rejects invalid visibility: %j',
        (visibility) => {
            expect(validate({visibility})).toBe(false);
            expect(validate({items: [{name: 'Invalid', href: 'page.md', visibility}]})).toBe(false);
        },
    );
});

describe('toc noIndex', () => {
    const ajv = new Ajv({strict: false, allowUnionTypes: true});
    addFormats(ajv);
    const validate = ajv.compile(schemas.tocSchemaJson);
    const invalidNoIndexValues = ['true', 1, null, {}, []];

    it.each([true, false])('accepts root noIndex: %s', (noIndex) => {
        expect(validate({noIndex})).toBe(true);
    });

    it.each([true, false])('accepts item noIndex: %s', (noIndex) => {
        expect(validate({items: [{name: 'Page', href: 'page.md', noIndex}]})).toBe(true);
    });

    it.each(invalidNoIndexValues)('rejects root noIndex: %j', (noIndex) => {
        expect(validate({noIndex})).toBe(false);
    });

    it.each(invalidNoIndexValues)('rejects item noIndex: %j', (noIndex) => {
        expect(validate({items: [{name: 'Page', href: 'page.md', noIndex}]})).toBe(false);
    });
});

describe('toc search groups', () => {
    const ajv = new Ajv({strict: false, allowUnionTypes: true});
    addFormats(ajv);
    const validate = ajv.compile(schemas.tocSchemaJson);
    const include = {path: 'guide/toc.yaml', mode: 'link'};

    it('accepts named groups, nested overrides and explicit titles on inline includes', () => {
        expect(
            validate({
                items: [
                    {
                        name: 'Mail',
                        searchGroup: true,
                        items: [
                            {href: 'intro.md'},
                            {href: 'api.md', searchGroup: {title: 'Mail API'}},
                        ],
                    },
                    {name: 'Disk', include, searchGroup: true},
                    {include, searchGroup: {title: '{{product}} support'}},
                ],
            }),
        ).toBe(true);
    });

    it('requires a non-blank item name when using searchGroup: true', () => {
        expect(validate({items: [{include, searchGroup: true}]})).toBe(false);
        expect(validate({items: [{name: '  ', href: 'page.md', searchGroup: true}]})).toBe(false);
    });

    it.each([
        false,
        'true',
        null,
        1,
        [],
        {},
        {title: ''},
        {title: ' '},
        {title: 1},
        {title: 'A', id: 'a'},
    ])('rejects invalid searchGroup %j', (searchGroup) => {
        expect(validate({items: [{name: 'Guide', href: 'page.md', searchGroup}]})).toBe(false);
    });

    it('rejects searchGroup at the TOC root', () => {
        expect(validate({searchGroup: {title: 'Guide'}})).toBe(false);
    });
});
