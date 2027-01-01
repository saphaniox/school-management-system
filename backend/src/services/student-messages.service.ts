import * as model from '../models/student-messages.model.js';
export const listStudents = (schoolId: string, userId: string, role: string) => model.listMessageStudents(schoolId, userId, role);
export const recipients = (schoolId: string, userId: string, role: string, studentId: string) => model.messageRecipients(schoolId, userId, role, studentId);
export const thread = (schoolId: string, userId: string, role: string, studentId: string) => model.messageRecipients(schoolId, userId, role, studentId).then(() => model.listStudentMessages(schoolId, userId, studentId));
export const send = (schoolId: string, userId: string, role: string, studentId: string, recipientId: string, body: string) => model.sendStudentMessage(schoolId, userId, role, studentId, recipientId, body);
