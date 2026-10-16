// Express Request-এ auth মিডলওয়্যার যে ইউজার বসায় তার টাইপ
import "express";

declare global {
  namespace Express {
    interface Request {
      user: any;
    }
  }
}

export {};
