import { useMutation, useQueryClient } from "@tanstack/react-query";
import { putFetch } from "@/utils/api/fetch";

export interface UpdateUserProfileRequest {
  username: string;
}

export interface UpdateUserProfileResponse {
  id: string;
  email: string;
  country: string;
  walletAddress: string;
  username: string | null;
  name?: string | null;
  kycStatus?: string | null;
}

export interface UpdateUserProfileError {
  error: string;
  message: string;
  statusCode: number;
}

const updateUserProfileFn = async (
  payload: UpdateUserProfileRequest
): Promise<UpdateUserProfileResponse> => {
  const res = await putFetch<UpdateUserProfileResponse, UpdateUserProfileRequest>(
    "/users/profile",
    payload
  );
  return res.data;
};

export const useUpdateUserProfile = () => {
  const queryClient = useQueryClient();

  return useMutation<UpdateUserProfileResponse, UpdateUserProfileError, UpdateUserProfileRequest>({
    mutationFn: updateUserProfileFn,
    onSuccess: () => {
      // Invalidate and refetch user profile after successful update
      queryClient.invalidateQueries({ queryKey: ["user_profile"] });
    },
  });
};
