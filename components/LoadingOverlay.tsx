"use client";

import Image from "next/image";

const LoadingOverlay = () => {
    return (
        <div className="fixed inset-0 z-100 flex items-center justify-center bg-white/40 backdrop-blur-sm">
            <div className="relative flex items-center justify-center">

                {/* Spinner Ring */}
                <div className="absolute w-16 h-16 rounded-full border-4 border-[#2200FF]/20 border-t-[#2200FF] animate-spin" />

                {/* Logo */}
                <Image
                    src="/logos/App_Icon.png"
                    alt="Hodl Logo"
                    width={36}
                    height={36}
                    className="z-10"
                    priority
                />
            </div>
        </div>
    );
};

export default LoadingOverlay;