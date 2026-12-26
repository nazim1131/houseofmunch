import { BadRequestException, Injectable } from "@nestjs/common";
import * as bcrypt from "bcryptjs";

const BCRYPT_WORK_FACTOR = 12;

// Precomputed valid bcrypt hash shape used strictly for constant-time timing parity on missing emails.
const TIMING_PARITY_HASH = "$2b$12$CwTycUXWue0Thq9StjUM0uJ8u4oQ.xM8xQ7o7bV9pT7E7tY5i1R2a";

@Injectable()
export class PasswordService {
  async hash(plaintext: string): Promise<string> {
    if (!plaintext || plaintext.length < 8) {
      throw new BadRequestException("Password must be at least 8 characters long.");
    }
    return bcrypt.hash(plaintext, BCRYPT_WORK_FACTOR);
  }

  async verify(plaintext: string, passwordHash: string | undefined): Promise<boolean> {
    if (!plaintext || !passwordHash) {
      await bcrypt.compare(plaintext || "invalid", TIMING_PARITY_HASH);
      return false;
    }
    return bcrypt.compare(plaintext, passwordHash);
  }
}
