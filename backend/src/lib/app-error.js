/**
 * Custom error untuk service layer & API.
 * Memberikan statusCode dan code yang konsisten untuk error response.
 */
export class AppError extends Error {
    statusCode;
    code;
    constructor(statusCode, code, message) {
        super(message);
        this.name = "AppError";
        this.statusCode = statusCode;
        this.code = code;
    }
}
//# sourceMappingURL=app-error.js.map