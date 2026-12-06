import { Logger } from '@nestjs/common';
import { ConsoleProvider } from '../../console.provider';

describe('ConsoleProvider', () => {
  afterEach(() => jest.restoreAllMocks());

  it('logs no recipient, subject, content or OTP', async () => {
    const log = jest
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);
    await new ConsoleProvider().sendEmail({
      to: 'fixture@example.com',
      subject: 'Private registration',
      text: 'Your OTP is 123456',
      html: '<p>123456</p>',
    });
    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith(
      'Email suppressed by console provider (no delivery)',
    );
  });
});
