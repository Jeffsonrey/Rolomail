import { ALL_ROLES, HOME_BY_ROLE, roleLabel } from './account';

describe('roles', () => {
  it('names every role for people', () => {
    expect(ALL_ROLES.map(roleLabel)).toEqual([
      'Business Client',
      'Sales Representative',
      'Embroidery Employee',
      'Administrator',
    ]);
  });

  it('gives every role its own home', () => {
    expect(new Set(Object.values(HOME_BY_ROLE)).size).toBe(ALL_ROLES.length);
  });
});
