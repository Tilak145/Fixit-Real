"use client";

// What the signed-in teammate may do, shared with every dashboard screen.
import { createContext, useContext } from "react";
import { FULL_ACCESS, type Access } from "@/lib/team-access";

export const AccessContext = createContext<Access>(FULL_ACCESS);

export const useAccess = () => useContext(AccessContext);
