/**
 * Map of known API error codes to user-friendly messages
 */
const ERROR_MESSAGES: Record<string, string> = {
  // Repayment errors
  INSUFFICIENT_BALANCE: "You don't have enough tokens to complete this repayment. Please check your wallet balance.",
  LOAN_NOT_FOUND: "This loan could not be found. It may have already been repaid.",
  LOAN_ALREADY_REPAID: "This loan has already been fully repaid.",
  INVALID_REPAY_AMOUNT: "The repayment amount is invalid. Please enter a valid amount.",
  RepayWithNgnFailed: "NGN repayment is currently not available for this network. Please use cNGN to repay your loan instead.",
  
  // Withdrawal errors
  HEALTH_FACTOR_TOO_LOW: "Repay active loans to unlock your collateral. Withdrawing now would put your position at risk of liquidation.",
  INSUFFICIENT_COLLATERAL: "You don't have enough collateral to withdraw this amount.",
  POSITION_NOT_FOUND: "This collateral position could not be found.",
  
  // Borrow errors
  BORROW_LIMIT_EXCEEDED: "You've reached your maximum borrow limit. Deposit more collateral to borrow more.",
  HEALTH_FACTOR_BELOW_THRESHOLD: "This borrow would put your position at risk of liquidation. Try borrowing a smaller amount.",
  
  // Deposit errors
  DEPOSIT_FAILED: "Failed to deposit collateral. Please try again.",
  ALLOWANCE_TOO_LOW: "Please approve the token before depositing.",
  
  // Send/Transfer errors
  TRANSFER_AMOUNT_EXCEEDS_BALANCE: "You don't have enough tokens to complete this transfer.",
  INSUFFICIENT_FUNDS: "You don't have enough funds to complete this transfer.",
  
  // Generic errors
  EXECUTION_REVERTED: "The transaction couldn't be completed. Please try again.",
  NETWORK_ERROR: "Network error. Please check your connection and try again.",
  RATE_LIMITED: "Too many requests. Please wait a moment and try again.",
};

/**
 * Error response structure from the API
 */
interface ApiErrorResponse {
  error?: string;
  message?: string;
  details?: string | {
    name?: string;
    args?: unknown;
  };
  statusCode?: number;
}

/**
 * Extract user-friendly error message from an API error
 *
 * @param error - The error object from axios or the API
 * @param context - Optional request context (e.g. chainId, tokenAddress) for contextual messages
 * @returns A user-friendly error message
 */
export function getApiErrorMessage(error: unknown, context?: { chainId?: string; tokenAddress?: string }): string {
  // Default message
  const defaultMessage = "Something went wrong. Please try again.";

  if (!error) return defaultMessage;

  // Handle axios error structure
  const axiosError = error as { response?: { data?: ApiErrorResponse }; message?: string };
  const apiError = axiosError.response?.data;

  if (apiError) {
    // Check for specific error code in details.name
    if (apiError.details && typeof apiError.details === "object" && apiError.details.name) {
      const knownMessage = ERROR_MESSAGES[apiError.details.name];
      if (knownMessage) {
        return knownMessage;
      }
    }

    // Check for error type
    if (apiError.error) {
      const knownMessage = ERROR_MESSAGES[apiError.error];
      if (knownMessage) {
        return knownMessage;
      }
    }

    // Use the API's message if it's user-friendly (doesn't contain technical details)
    if (apiError.message && !apiError.message.includes("Execution reverted") && !apiError.message.includes("0x")) {
      return apiError.message;
    }

    // Map error types to messages
    if (apiError.error === "PaybackLoanFailed") {
      return "Failed to process repayment. Please check your wallet balance and try again.";
    }
    if (apiError.error === "WithdrawCollateralFailed") {
      return "Failed to withdraw collateral. Please try again.";
    }
    if (apiError.error === "BorrowFailed") {
      return "Failed to process borrow. Please try again.";
    }
    if (apiError.error === "DepositCollateralFailed") {
      const chainIdLower = context?.chainId?.toLowerCase() ?? "";
      const isAvalanche = chainIdLower === "0xa86a" || chainIdLower === "43114";
      const isNativeToken =
        !context?.tokenAddress ||
        context.tokenAddress.toLowerCase() === "0x0000000000000000000000000000000000000001";
      if (isAvalanche && isNativeToken) {
        return "Deposit failed. The server may not yet support depositing native AVAX on Avalanche. Please try again later or contact support.";
      }
      if (isAvalanche) {
        return "Deposit failed on Avalanche. The server may not yet support this network. Please try again later or contact support.";
      }
      return "Failed to deposit collateral. Please try again.";
    }
    if (apiError.error === "SendFundsFailed") {
      // Check for ERC20 transfer amount exceeds balance
      if (apiError.message?.includes("transfer amount exceeds balance")) {
        return ERROR_MESSAGES.TRANSFER_AMOUNT_EXCEEDS_BALANCE;
      }
      if (apiError.message?.includes("insufficient funds")) {
        return ERROR_MESSAGES.INSUFFICIENT_FUNDS;
      }
      return "Failed to send funds. Please check your balance and try again.";
    }
    if (apiError.error === "RepayWithNgnFailed") {
      // Check if it's a Base chain / Alchemy issue
      const detailsStr = typeof apiError.details === "string" ? apiError.details : "";
      if (detailsStr.includes("Unsupported chainId for Alchemy") || detailsStr.includes("8453")) {
        return "NGN repayment is currently not available for Base network. Please use cNGN to repay your loan instead.";
      }
      // Use the mapped message or fallback to API message
      return ERROR_MESSAGES.RepayWithNgnFailed || apiError.message || "Failed to initiate NGN repayment. Please try again.";
    }
  }
  
  // If we have a direct error object with these properties
  const directError = error as ApiErrorResponse;
  if (directError.details && typeof directError.details === "object" && directError.details.name) {
    const knownMessage = ERROR_MESSAGES[directError.details.name];
    if (knownMessage) {
      return knownMessage;
    }
  }
  
  // Fallback to generic axios message check
  if (axiosError.message && !axiosError.message.includes("Request failed with status code")) {
    return axiosError.message;
  }
  
  return defaultMessage;
}

/**
 * Get error title based on error type
 */
export function getApiErrorTitle(error: unknown): string {
  const axiosError = error as { response?: { data?: ApiErrorResponse } };
  const apiError = axiosError.response?.data;
  
  if (apiError?.error === "PaybackLoanFailed") {
    return "Repayment failed";
  }
  if (apiError?.error === "WithdrawCollateralFailed") {
    return "Withdrawal failed";
  }
  if (apiError?.error === "BorrowFailed") {
    return "Borrow failed";
  }
  if (apiError?.error === "DepositCollateralFailed") {
    return "Deposit failed";
  }
  
  return "Transaction failed";
}
