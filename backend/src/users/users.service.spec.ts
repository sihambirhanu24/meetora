import {
  BadRequestException,
  ConflictException,
  UnauthorizedException,
} from "@nestjs/common";
import * as bcrypt from "bcrypt";
import { UsersService } from "./users.service";

const USER_ID = "11111111-1111-4111-8111-111111111111";
// Minimal valid 1x1 PNG bytes
const VALID_PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52,
]);
const VALID_PNG_DATA_URL = `data:image/png;base64,${VALID_PNG_BYTES.toString("base64")}`;

describe("UsersService — Avatar Validation & Account Deletion", () => {
  const createHarness = () => {
    const prisma: any = {
      user: {
        findUnique: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      workspace: { findMany: jest.fn().mockResolvedValue([]) },
      refreshToken: { updateMany: jest.fn() },
      $transaction: jest.fn(async (fn: any) => fn(prisma)),
    };
    const config: any = { get: jest.fn((_k: string, d?: any) => d) };
    return { service: new UsersService(prisma, config), prisma };
  };

  it("accepts valid PNG magic bytes and strips sensitive fields", async () => {
    const { service, prisma } = createHarness();
    prisma.user.update.mockResolvedValue({
      id: USER_ID,
      email: "a@example.com",
      profileImage: VALID_PNG_DATA_URL,
      passwordHash: "secret-hash",
      googleId: "google-sub",
    });

    const res = await service.updateAvatar(USER_ID, VALID_PNG_DATA_URL);
    expect(res.profileImage).toBe(VALID_PNG_DATA_URL);
    expect(res.passwordHash).toBeUndefined();
    expect(res.googleId).toBeUndefined();
    expect(res.hasPassword).toBe(true);
    expect(res.googleLinked).toBe(true);
  });

  it("rejects SVG, mismatched magic bytes, and oversized images", async () => {
    const { service } = createHarness();

    await expect(
      service.updateAvatar(
        USER_ID,
        `data:image/svg+xml;base64,${Buffer.from("<svg/>").toString("base64")}`,
      ),
    ).rejects.toThrow(BadRequestException);

    // Fake PNG containing HTML bytes
    await expect(
      service.updateAvatar(
        USER_ID,
        `data:image/png;base64,${Buffer.from("<script>alert(1)</script>").toString("base64")}`,
      ),
    ).rejects.toThrow(BadRequestException);

    // Oversized > 64KB
    const big = Buffer.alloc(65 * 1024, 0x00);
    big[0] = 0x89;
    big[1] = 0x50;
    big[2] = 0x4e;
    big[3] = 0x47;
    await expect(
      service.updateAvatar(USER_ID, `data:image/png;base64,${big.toString("base64")}`),
    ).rejects.toThrow(BadRequestException);
  });

  it("requires password reauth and blocks deleting account with shared owned workspaces", async () => {
    const { service, prisma } = createHarness();
    const passwordHash = await bcrypt.hash("CorrectPass1!", 4);
    prisma.user.findUnique.mockResolvedValue({
      id: USER_ID,
      passwordHash,
    });

    await expect(service.deleteAccount(USER_ID, {})).rejects.toThrow(
      UnauthorizedException,
    );
    await expect(
      service.deleteAccount(USER_ID, { currentPassword: "WrongPassword!" }),
    ).rejects.toThrow(UnauthorizedException);

    prisma.workspace.findMany.mockResolvedValueOnce([
      { id: "w1", name: "Core Team", _count: { members: 3 } },
    ]);
    await expect(
      service.deleteAccount(USER_ID, { currentPassword: "CorrectPass1!" }),
    ).rejects.toThrow(ConflictException);

    prisma.workspace.findMany.mockResolvedValueOnce([]);
    const res = await service.deleteAccount(USER_ID, {
      currentPassword: "CorrectPass1!",
    });
    expect(res.message).toContain("deleted");
    expect(prisma.refreshToken.updateMany).toHaveBeenCalled();
    expect(prisma.user.delete).toHaveBeenCalledWith({ where: { id: USER_ID } });
  });

  it("requires typed DELETE confirmation for passwordless Google-only accounts", async () => {
    const { service, prisma } = createHarness();
    prisma.user.findUnique.mockResolvedValue({
      id: USER_ID,
      passwordHash: null,
    });

    await expect(
      service.deleteAccount(USER_ID, { confirmation: "NOPE" }),
    ).rejects.toThrow(BadRequestException);

    const res = await service.deleteAccount(USER_ID, { confirmation: "DELETE" });
    expect(res.message).toContain("deleted");
  });
});
