import { z } from "zod";

export const createTaskInputSchema = z.object({
  title: z.string().min(1).max(200),
});

export const getTasksInputSchema = z.object({
  completed: z.boolean().optional(),
});

export const deleteTaskInputSchema = z.object({
  taskId: z.string().min(1),
});

export const completeTaskInputSchema = z.object({
  taskId: z.string().min(1),
});

export const loginInputSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});
