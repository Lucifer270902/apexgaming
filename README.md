# Apex Gaming Backend

## Quick Start

### 1. Install dependencies
```bash
cd apex-backend
npm install
```

### 2. Start server
```bash
# Development (auto-restart on changes)
npm run dev

# Production
npm start
```

### 3. Server runs on
```
http://localhost:5000
```

---

## All API Endpoints

### AUTH
| Method | URL | Description |
|--------|-----|-------------|
| POST | /api/auth/register | Register new user |
| POST | /api/auth/verify-otp | Verify phone OTP |
| POST | /api/auth/resend-otp | Resend OTP |
| POST | /api/auth/login | Login |
| POST | /api/auth/forgot-password | Forgot password |
| POST | /api/auth/reset-password | Reset password |
| POST | /api/auth/admin/login | Admin login |

### WALLET (requires user token)
| Method | URL | Description |
|--------|-----|-------------|
| GET | /api/wallet/balance | Get balance |
| GET | /api/wallet/payment-settings | Get UPI/bank details |
| POST | /api/wallet/deposit | Request deposit |
| POST | /api/wallet/withdraw/send-otp | Send withdrawal OTP |
| POST | /api/wallet/withdraw | Request withdrawal |
| GET | /api/wallet/transactions | Transaction history |

### ADMIN (requires admin token)
| Method | URL | Description |
|--------|-----|-------------|
| GET | /api/admin/dashboard | Stats overview |
| GET | /api/admin/deposits | All deposit requests |
| POST | /api/admin/deposits/approve | Approve deposit |
| POST | /api/admin/deposits/reject | Reject deposit |
| GET | /api/admin/withdrawals | All withdrawal requests |
| POST | /api/admin/withdrawals/approve | Approve withdrawal |
| POST | /api/admin/withdrawals/reject | Reject withdrawal |
| GET | /api/admin/users | All users |
| PUT | /api/admin/users/:id/toggle-ban | Ban/unban user |
| POST | /api/admin/users/adjust-balance | Manually adjust balance |
| GET | /api/admin/payment-settings | Get payment settings |
| PUT | /api/admin/payment-settings | Update UPI/bank/QR |

---

## Default Admin Login
```
Username: apexowner
Password: ApexOwner@2025#Secure!
URL: POST /api/auth/admin/login
```

## Mock OTP
```
Any verification → use OTP: 123456
```

## Min Deposit & Withdrawal
```
Both: ₹500 minimum
Deposit: No maximum limit
```
