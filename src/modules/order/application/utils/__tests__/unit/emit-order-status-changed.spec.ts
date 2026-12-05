import { Logger } from '@nestjs/common';
import { emitOrderStatusChanged } from '../../emit-order-status-changed';

describe('emitOrderStatusChanged', () => {
  it('does not throw when a synchronous notification listener fails', () => {
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    try {
      const emit = jest.fn(() => {
        throw new Error('Notification unavailable');
      });
      expect(() =>
        emitOrderStatusChanged({ emit } as never, {} as never),
      ).not.toThrow();
      expect(emit).toHaveBeenCalledTimes(1);
      expect(error).toHaveBeenCalled();
    } finally {
      error.mockRestore();
    }
  });
});
