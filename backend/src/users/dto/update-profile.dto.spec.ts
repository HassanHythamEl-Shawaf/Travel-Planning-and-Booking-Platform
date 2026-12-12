import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { UpdateProfileDto } from './update-profile.dto';

describe('UpdateProfileDto phone validation', () => {
  async function phoneErrors(phone: string) {
    const dto = plainToInstance(UpdateProfileDto, { phone });
    return validate(dto);
  }

  it.each(['+201012345678', '+20 101 234 5678', '010 1234 5678', ''])(
    'accepts a phone number in the supported format: %s',
    async (phone) => {
      await expect(phoneErrors(phone)).resolves.toHaveLength(0);
    },
  );

  it.each(['abc', '123abc', '++201012345678', '+ 201012345678'])(
    'rejects invalid phone characters or formatting: %s',
    async (phone) => {
      const errors = await phoneErrors(phone);
      expect(errors).toHaveLength(1);
      expect(errors[0].constraints).toHaveProperty('matches');
    },
  );
});
