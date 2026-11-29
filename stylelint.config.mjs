/**
 * Colour is named once, as a token on :root in src/app/styles/base.css
 * (docs/design-system.md, "Tokens"). Every other stylesheet uses var(--token),
 * so a hex literal anywhere else is a colour with no name and no place to change.
 */
export default {
  rules: {
    'color-no-hex': true,
  },
  overrides: [
    {
      files: [ 'src/app/styles/base.css' ],
      rules: { 'color-no-hex': null },
    },
  ],
}
