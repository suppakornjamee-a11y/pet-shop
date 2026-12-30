import type { Locale } from "@/i18n/config";
import { getLocale } from "@/i18n/get-locale";

/**
 * แปลข้อความ error/message ที่ server action ฝั่ง dashboard ส่งกลับไปแสดงบนหน้าจอ (toast ฯลฯ)
 * ข้อความต้นทางในโค้ดยังเป็นภาษาไทย — แปลเฉพาะตอนส่งกลับเมื่อผู้ใช้เลือกภาษาอังกฤษ
 * ใช้เฉพาะใน server action ของฝั่ง dashboard (ไม่ใช้กับ LIFF / ข้อความ LINE)
 */
const EN: Record<string, string> = {
  "ออเดอร์นี้สร้างมาเกิน 2 วันแล้ว แก้ไขได้เฉพาะผู้จัดการเท่านั้น": "This order was created more than 2 days ago; only a manager can edit it",
  "กรุณาเลือกสาขาก่อนบันทึกรายการ": "Please select a branch before saving",
  "ไม่มีสิทธิ์แก้ไขออเดอร์ของสาขาอื่น": "You cannot edit another branch's order",
  "ไม่พบสาขา": "Branch not found",
  "บันทึกสาขาเรียบร้อย": "Branch saved",
  "รหัสสาขานี้มีอยู่แล้ว": "This branch code already exists",
  "รหัสสาขาอย่างน้อย 2 ตัวอักษร": "Branch code must be at least 2 characters",
  "รหัสสาขายาวเกินไป": "Branch code is too long",
  "รหัสสาขาใช้ได้เฉพาะตัวอักษรและตัวเลข": "Branch code may only contain letters and numbers",
  "กรุณากรอกชื่อสาขา": "Please enter the branch name",
  "กรุณากรอกชื่อสาขาภาษาอังกฤษ": "Please enter the English branch name",
  "กรุณาเลือกสาขา": "Please select a branch",
  "ไม่มีสิทธิ์จัดการผู้ใช้สาขาอื่น": "You cannot manage users from another branch",
  "สร้างออเดอร์เรียบร้อย": "Order created",
  "ไม่พบออเดอร์": "Order not found",
  "แก้ไขได้เฉพาะออเดอร์ที่ยังรอชำระเงินเท่านั้น": "Only orders awaiting payment can be edited",
  "แก้ไขออเดอร์เรียบร้อย สร้าง QR ใหม่แล้ว (15 นาที)": "Order updated and a new QR code was generated (15 minutes)",
  "ออเดอร์นี้ยังไม่ได้ชำระมัดจำ": "The deposit for this order has not been paid",
  "ออเดอร์นี้ถูกยกเลิกแล้ว": "This order has been cancelled",
  "ออเดอร์ต้องเริ่มดำเนินการก่อน จึงจะเก็บยอดคงเหลือได้": "The order must be in progress before the remaining balance can be collected",
  "มีรายการชำระเงินที่ยังไม่เสร็จสิ้นอยู่แล้ว": "There is already an unfinished payment",
  "ไม่มียอดคงเหลือให้เก็บแล้ว": "There is no remaining balance to collect",
  "สร้าง QR ยอดคงเหลือเรียบร้อย": "Remaining balance QR code created",
  "ไม่พบรายการชำระเงิน": "Payment not found",
  "รายการนี้ยืนยันแล้ว ไม่ต้องสร้าง QR ใหม่": "This payment is already verified; no need to create a new QR code",
  "ต้องยืนยันคิวก่อนจึงจะสร้าง QR ให้ลูกค้าชำระเงินได้": "The queue must be approved before creating a payment QR code for the customer",
  "สร้าง QR ใหม่เรียบร้อย (มีเวลา 15 นาที)": "New QR code created (valid for 15 minutes)",
  "ไม่มีสิทธิ์ส่งยอดชำระเงิน": "You do not have permission to send the payment amount",
  "ต้องยืนยันคิวก่อนจึงจะส่งยอดให้ลูกค้าชำระเงินได้": "The queue must be approved before sending the amount to the customer",
  "ลูกค้ายังไม่ได้เชื่อมต่อ LINE ในระบบ": "The customer has not connected LINE",
  "ยังไม่ได้ตั้งค่าการเชื่อมต่อ LINE ของร้าน": "The shop's LINE connection is not configured",
  "ไม่มีรายการชำระเงินที่ค้างอยู่ให้ส่ง": "There is no pending payment to send",
  "ลูกค้าแนบสลิปมาแล้ว รอตรวจสอบการชำระเงิน": "The customer has already attached a slip; payment is awaiting review",
  "ส่งยอดไปทางไลน์ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง": "Could not send the amount via LINE. Please try again",
  "ส่งยอดไปทางไลน์เรียบร้อยแล้ว (ต่ออายุ QR ให้ 15 นาที)": "Amount sent via LINE (QR renewed for 15 minutes)",
  "ส่งยอดไปทางไลน์เรียบร้อยแล้ว": "Amount sent via LINE",
  "ชำระเงินนี้ยืนยันไปแล้ว": "This payment has already been verified",
  "ต้องยืนยันคิวก่อนจึงจะยืนยันการชำระเงินได้": "The queue must be approved before verifying payment",
  "ยืนยันการชำระเงินเรียบร้อย": "Payment verified",
  "กรุณาระบุเหตุผลที่ปฏิเสธสลิป": "Please provide a reason for rejecting the slip",
  "ปฏิเสธสลิปแล้ว": "Slip rejected",
  "ยืนยันคิวได้เฉพาะพนักงานหรือผู้จัดการเท่านั้น": "Only staff or a manager can approve the queue",
  "ออเดอร์นี้ยืนยันคิวไปแล้ว": "This order's queue has already been approved",
  "ยืนยันคิวแล้ว": "Queue approved",
  "ออเดอร์นี้ไม่ได้อยู่ระหว่างรอเช็คคิว": "This order is not awaiting queue approval",
  "กรุณาระบุเหตุผลที่ปฏิเสธคิว": "Please provide a reason for rejecting the queue",
  "แจ้งลูกค้าให้เลือกวันเวลาใหม่แล้ว": "The customer has been asked to choose a new date/time",
  "ปฏิเสธคิวแล้ว": "Queue rejected",
  "สถานะไม่ถูกต้อง": "Invalid status",
  "จัดการสถานะออเดอร์ฝากเลี้ยงได้เฉพาะผู้จัดการเท่านั้น": "Only a manager can manage boarding order statuses",
  "เริ่มดำเนินการงานอาบน้ำได้เฉพาะช่างอาบน้ำหรือผู้จัดการเท่านั้น": "Only a groomer or a manager can start a bath order",
  "เช็คเอ้าท์ได้เฉพาะพนักงานหรือผู้จัดการเท่านั้น": "Only staff or a manager can check out",
  "ยังไม่ถึงวันใช้บริการ จึงยังดำเนินการไม่ได้": "The service date has not arrived yet, so this cannot be processed",
  "ออเดอร์ฝากเลี้ยงต้องชำระเงินเต็มจำนวนก่อนเริ่มดำเนินการ": "Boarding orders must be fully paid before starting",
  "ต้องชำระเงินให้ครบก่อนเช็คเอ้าท์": "Payment must be completed before check-out",
  "เฉพาะช่างอาบน้ำหรือผู้จัดการเท่านั้น": "Only a groomer or a manager can do this",
  "ใช้ได้เฉพาะออเดอร์อาบน้ำ": "Only available for bath orders",
  "ออเดอร์นี้ยังไม่ได้เริ่มดำเนินการ": "This order has not been started",
  "อัปเดตสถานะเรียบร้อย": "Status updated",
  "ลูกค้าแนบสลิปมาแล้ว กรุณายืนยันหรือปฏิเสธสลิปก่อนแก้ค่าใช้จ่าย": "The customer has attached a slip. Please approve or reject it before changing the fare",
  "ไม่มีสิทธิ์จัดการการชำระเงิน": "You do not have permission to manage payments",
  "กรุณาใส่ระยะทาง": "Please enter the distance",
  "บันทึกแล้วว่าลบกล้องเรียบร้อย": "Marked the camera share as removed",
  "ออเดอร์นี้ไม่มีกล้องที่ต้องลบ": "This order has no camera share to remove",
  "ไม่มีสิทธิ์จัดการกล้องของออเดอร์นี้": "You do not have permission to manage this order's camera",
  "กรุณาเลือกวันที่และเวลาให้ครบ": "Please choose both a date and a time",
  "เลือกวันที่และเวลาล่วงหน้าไม่ได้": "The date and time cannot be in the future",
  "วันที่ต้องไม่ก่อนวันเช็คอินที่จองไว้": "The date cannot be before the booked check-in date",
  "ออเดอร์นี้ชำระเงินครบถ้วนแล้ว แก้ไขรายการไม่ได้อีก": "This order is fully paid; items can no longer be changed",
  "กรุณากรอกยอดเงิน": "Please enter an amount",
  "กรุณากรอกรายละเอียด": "Please enter details",
  "กรุณายืนยันว่าลูกค้ารับทราบและยินยอมรายการนี้แล้ว": "Please confirm that the customer has acknowledged and agreed to this item",
  "บันทึกค่าเสียหายเพิ่มเติมเรียบร้อย": "Extra charge saved",
  "ไม่พบรายการนี้": "Item not found",
  "แก้ไขค่าเสียหายเพิ่มเติมเรียบร้อย": "Extra charge updated",
  "ลบรายการเรียบร้อย": "Item deleted",
  "ไม่พบบริการนี้": "Service not found",
  "เพิ่มบริการเรียบร้อย": "Service added",
  "ออเดอร์ต้องมีอย่างน้อย 1 รายการ ลบรายการสุดท้ายไม่ได้": "An order must have at least 1 item; the last item cannot be deleted",
  "กรุณากรอกชื่อสินค้า": "Please enter a product name",
  "บันทึกสินค้าเรียบร้อย": "Product saved",
  "กรุณาเลือกไฟล์": "Please choose a file",
  "อ่านไฟล์ไม่ได้ กรุณาใช้ไฟล์ .xlsx ตามแบบฟอร์ม": "Could not read the file. Please use an .xlsx file based on the template",
  "ไม่พบข้อมูลในไฟล์": "No data found in the file",
  "จำนวนต้องมากกว่า 0": "Quantity must be greater than 0",
  "ไม่พบสินค้า": "Product not found",
  "ปรับสต็อกเรียบร้อย": "Stock adjusted",
  "ลบสินค้าเรียบร้อย": "Product deleted",
  "กรุณากรอกชื่อหมวดหมู่": "Please enter a category name",
  "ชื่อหมวดหมู่นี้มีอยู่แล้ว": "This category name already exists",
  "บันทึกหมวดหมู่เรียบร้อย": "Category saved",
  "ลบไม่ได้ ยังมีห้อง/พื้นที่ในหมวดนี้อยู่ กรุณาย้ายหรือลบห้องก่อน": "Cannot delete: this category still has rooms/areas. Please move or delete them first",
  "ลบหมวดหมู่เรียบร้อย": "Category deleted",
  "กรุณาเลือกหมวดหมู่": "Please select a category",
  "กรุณากรอกชื่อ/เลขห้อง": "Please enter a room name/number",
  "ชื่อ/เลขยูนิตนี้มีอยู่แล้วในหมวดนี้": "This unit name/number already exists in this category",
  "บันทึกห้องพักเรียบร้อย": "Room saved",
  "ลบห้องพักเรียบร้อย": "Room deleted",
  "กรุณากรอกชื่อบริการ": "Please enter a service name",
  "บันทึกบริการเรียบร้อย": "Service saved",
  "ลบบริการเรียบร้อย": "Service deleted",
  "กรุณากรอกชื่อธนาคาร/ช่องทาง": "Please enter a bank name/channel",
  "กรุณากรอกชื่อบัญชี": "Please enter an account name",
  "เลขบัญชีต้องเป็นตัวเลข 10-12 หลัก (คั่นด้วย - ได้ ไม่นับรวมจำนวนหลัก)": "Account number must be 10-12 digits (dashes allowed and not counted)",
  "กรุณากรอกหมายเลขพร้อมเพย์": "Please enter a PromptPay number",
  "บันทึกบัญชีเรียบร้อย": "Account saved",
  "ลบบัญชีเรียบร้อย": "Account deleted",
  "ชื่อผู้ใช้อย่างน้อย 3 ตัวอักษร": "Username must be at least 3 characters",
  "กรุณากรอกชื่อ": "Please enter a name",
  "รหัสผ่านอย่างน้อย 4 ตัวอักษร": "Password must be at least 4 characters",
  "กรุณาเลือกระดับช่างอาบน้ำ (Junior/Senior)": "Please select a groomer level (Junior/Senior)",
  "ชื่อผู้ใช้หรืออีเมลนี้มีอยู่แล้ว": "This username or email already exists",
  "เพิ่มผู้ใช้งานเรียบร้อย": "User added",
  "อัปเดตผู้ใช้งานเรียบร้อย": "User updated",
  "ไม่สามารถลบบัญชีตัวเองได้": "You cannot delete your own account",
  "ลบผู้ใช้งานเรียบร้อย": "User deleted",
  "รูปแบบวันที่ไม่ถูกต้อง": "Invalid date format",
  "กรุณากรอกชื่อวันหยุด": "Please enter a holiday name",
  "มีวันหยุดของวันที่นี้อยู่แล้ว": "A holiday already exists on this date",
  "บันทึกวันหยุดไม่สำเร็จ กรุณาลองใหม่": "Could not save the holiday. Please try again",
  "บันทึกวันหยุดเรียบร้อย": "Holiday saved",
  "ลบวันหยุดเรียบร้อย": "Holiday deleted",
  "กรุณากรอกชื่อร้าน": "Please enter the shop name",
  "บันทึกข้อมูลร้านเรียบร้อย": "Shop information saved",
  "กรุณากรอกชื่อยา": "Please enter a medicine name",
  "ระยะคุ้มครองเห็บต้องมีทั้งจำนวนและหน่วย หรือเว้นว่างทั้งคู่": "Tick protection must have both an amount and a unit, or leave both empty",
  "ระยะคุ้มครองหมัดต้องมีทั้งจำนวนและหน่วย หรือเว้นว่างทั้งคู่": "Flea protection must have both an amount and a unit, or leave both empty",
  "ไม่พบยานี้": "Medicine not found",
  "บันทึกข้อมูลยาเรียบร้อย": "Medicine information saved",
  "ยืนยันข้อมูลยาแล้ว": "Medicine information verified",
  "กรุณาเลือกยาจากฐานข้อมูล": "Please select a medicine from the database",
  "ไม่พบสัตว์เลี้ยง": "Pet not found",
  "บันทึกผลตรวจหลักฐานแล้ว": "Evidence review saved",
  "ไม่พบสัตว์เลี้ยงของออเดอร์นี้": "Pet not found for this order",
  "สัตว์เลี้ยงยังไม่มีข้อมูลยาเห็บหมัดให้ตรวจ": "This pet has no flea & tick medicine information to check",
  "บันทึกผลตรวจยาเห็บหมัดแล้ว": "Flea & tick check saved",
  "กรุณาพิมพ์ข้อความถึงลูกค้า": "Please type a message to the customer",
  "ลูกค้ายังไม่ได้ผูก LINE จึงส่งข้อความไม่ได้": "The customer has not linked LINE, so the message cannot be sent",
  "ส่งข้อความ LINE ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง": "Could not send the LINE message. Please try again",
  "ส่งข้อความถึงลูกค้าแล้ว": "Message sent to the customer",
  "ต้องมีสัตว์เลี้ยงอย่างน้อย 1 ตัว": "At least 1 pet is required",
  "บันทึกข้อมูลลูกค้าเรียบร้อย": "Customer saved",
  "บันทึกข้อมูลเรียบร้อย": "Saved",
  "เพิ่มสัตว์เลี้ยงเรียบร้อย": "Pet added",
  "อัปเดตข้อมูลลูกค้าเรียบร้อย": "Customer updated",
  "อัปเดตข้อมูลสัตว์เลี้ยงเรียบร้อย": "Pet updated",
  "ยังไม่ได้เลือกรายการ": "No items selected",
  "มีสินค้าบางรายการถูกปิดการขายหรือถูกลบไปแล้ว": "Some products are no longer on sale or have been deleted",
  "เปิดบิลและรับเงินเรียบร้อย": "Bill opened and payment received",
  "เปิดบิลเรียบร้อย รอลูกค้าสแกนจ่าย": "Bill opened; waiting for the customer to scan and pay",
  "อีเมลไม่ถูกต้อง": "Invalid email",
  "รหัสผ่านสั้นเกินไป": "Password is too short",
  "อีเมลนี้ถูกใช้กับบัญชีอื่นแล้ว": "This email is already used by another account",
  "บันทึกโปรไฟล์เรียบร้อย": "Profile saved",
  "กรุณาระบุเหตุผลที่ยกเลิก": "Please provide a reason for cancellation",
  "ไม่พบคำขอจอง": "Booking request not found",
  "คำขอนี้ถูกยกเลิกไปแล้ว": "This request has already been cancelled",
  "ยกเลิกคำขอจองแล้ว": "Booking request cancelled",
  "ยังไม่ได้ตั้งค่าอีเมล (SMTP) ในระบบ — ติดต่อผู้ดูแลระบบ": "Email (SMTP) is not configured — please contact the administrator",
  "ยังไม่ได้ตั้งค่าอีเมล (SMTP) ในระบบ": "Email (SMTP) is not configured",
  "ส่งอีเมลไม่สำเร็จ ลองใหม่อีกครั้ง": "Could not send the email. Please try again",
  "โหมดทดลอง — อีเมลไม่ได้ถูกส่งจริง กดดูตัวอย่างใบเสร็จได้": "Test mode — the email was not actually sent. You can open the receipt preview",
  "กรุณาเลือกลูกค้า": "Please select a customer",
  "ห้องย่อยที่เลือกไม่ตรงกับประเภทห้อง กรุณาเลือกห้องย่อยใหม่": "The selected sub-room does not match the room type. Please select another sub-room",
  "ไม่มีห้องว่างในช่วงเวลาดังกล่าว กรุณาเลือกประเภทห้องหรือช่วงเวลาอื่น": "No rooms are available for this period. Please choose another room type or period",
  "กรุณาเพิ่มบริการ ห้องพัก หรือสินค้าอย่างน้อย 1 รายการ": "Please add at least 1 service, room, or product",
  "กรุณาเลือกสัตว์เลี้ยงเพื่อคิดราคาห้องพัก": "Please select a pet to calculate the room price",
  "สัตว์เลี้ยงที่เลือกไม่ใช่ของลูกค้ารายนี้": "The selected pet does not belong to this customer",
  "กรุณาเลือกช่วงน้ำหนักของสุนัขเพื่อคิดราคาห้องพัก": "Please choose the dog weight tier to calculate the room price",
  "แพ็คเกจ 5 ฟรี 1 ใช้ได้เฉพาะลูกค้าที่เข้าพักเกิน 3 ครั้งขึ้นไป": "The 5+1 free package is only available to customers with more than 3 previous stays",
  "ไม่พบแพ็คเกจที่เลือก กรุณาเลือกใหม่": "The selected package was not found. Please choose again",
  "แพ็คเกจนี้ยังชำระเงินไม่ครบ จึงยังใช้ไม่ได้": "This package is not fully paid yet, so it cannot be used",
  "แพ็คเกจนี้ใช้ครบทุกคืนแล้ว": "All nights in this package have been used",
  "วันเช็คอินเลยวันหมดอายุของแพ็คเกจแล้ว": "The check-in date is after the package expiry date",
  "แพ็คเกจนี้ใช้ได้เฉพาะสัตว์เลี้ยงในช่วงน้ำหนักเดียวกับตอนที่ซื้อ": "This package can only be used for pets in the same weight range as when it was purchased",
  "คืนคงเหลือในแพ็คเกจไม่พอแล้ว กรุณาตรวจสอบแล้วลองใหม่": "Not enough nights left in the package. Please check and try again",
  "สร้างออเดอร์เรียบร้อย ใช้สิทธิ์แพ็คเกจ ไม่ต้องชำระเงินเพิ่ม": "Order created using the package. No payment needed",
  "กรุณาเลือกวันและเวลาคิวจากปฏิทินก่อนสร้างออเดอร์": "Please select a queue date and time from the calendar before creating the order",
  "ไม่สามารถจองคิวย้อนหลังได้ กรุณาเลือกเวลาในอนาคต": "Past queue times cannot be booked. Please choose a future time",
  "ไม่สามารถจองคิวย้อนหลังได้ กรุณาเลือกวันนี้หรือวันถัดไป": "Past dates cannot be booked. Please choose today or a later date",
  "ไม่สามารถแก้ไขการจองของวันที่ผ่านมาแล้วได้": "Bookings on past dates cannot be edited",
  "ช่วงเวลานี้มีคิวแล้ว กรุณาเลือกช่วงเวลาอื่น": "This time slot is already booked. Please choose another slot",
  "กรุณาระบุวัน-เวลาเช็คอินและเช็คเอาท์ของห้อง/พื้นที่": "Please specify the check-in and check-out date/time for the room/area",
  "เวลาเช็คเอาท์ต้องอยู่หลังเวลาเช็คอิน": "Check-out time must be after check-in time",
  "ห้อง/พื้นที่นี้ถูกจองในช่วงเวลาดังกล่าวแล้ว กรุณาเลือกห้องหรือช่วงเวลาอื่น": "This room/area is already booked for this period. Please choose another room or period",
  "สร้างออเดอร์ไม่สำเร็จ กรุณาลองใหม่": "Could not create the order. Please try again",
  "กรุณากรอกชื่อสัตว์เลี้ยง": "Please enter the pet's name",
  "วันที่ให้ยาเห็บหมัดต้องไม่เป็นวันในอนาคต": "The flea & tick medicine date cannot be in the future",
  "แนบหลักฐานได้ไม่เกิน 3 รูป": "You can attach up to 3 evidence photos",
  "กรุณากรอกพันธุ์": "Please enter the breed",
  "กรุณาเลือกวันเกิดสัตว์เลี้ยง": "Please select the pet's birth date",
  "กรุณากรอกน้ำหนัก": "Please enter the weight",
  "กรุณากรอกสี": "Please enter the color",
  "กรุณากรอกนิสัย": "Please enter the personality",
  "กรุณากรอกข้อควรระวังด้านความก้าวร้าว": "Please enter aggression cautions",
  "กรุณากรอกอาการแพ้หรือปัญหาสุขภาพ": "Please enter allergies or health issues",
  "กรุณากรอกรายละเอียดการให้อาหาร": "Please enter feeding details",
  "กรุณากรอกรายละเอียดการให้ยา": "Please enter medication details",
  "กรุณาแนบรูปสัตว์เลี้ยงอย่างน้อย 1 รูป": "Please attach at least 1 pet photo",
  "กรุณาแนบรูปสมุดวัคซีนอย่างน้อย 2 รูป": "Please attach at least 2 vaccine book photos",
  "แนบรูปสมุดวัคซีนได้ไม่เกิน 4 รูป": "You can attach up to 4 vaccine book photos",
  "กรุณากรอกชื่อเจ้าของ": "Please enter the owner's name",
  "กรุณากรอกเบอร์โทร": "Please enter a phone number",
  "กรุณาเลือกวันเกิด": "Please select a birth date",
};

const MONTHS: Record<string, string> = {
  "ม.ค.": "Jan", "ก.พ.": "Feb", "มี.ค.": "Mar", "เม.ย.": "Apr", "พ.ค.": "May", "มิ.ย.": "Jun",
  "ก.ค.": "Jul", "ส.ค.": "Aug", "ก.ย.": "Sep", "ต.ค.": "Oct", "พ.ย.": "Nov", "ธ.ค.": "Dec",
};

function translateDates(text: string): string {
  return text.replace(/(\d{1,2}) ([^\s\d()]+)(?: (\d{4}))?/g, (whole, d: string, mon: string, y?: string) => {
    const m = MONTHS[mon];
    if (!m) return whole;
    if (!y) return m + " " + Number(d);
    const year = Number(y) > 2400 ? Number(y) - 543 : Number(y);
    return m + " " + Number(d) + ", " + year;
  });
}

function roomUnitEn(name: string): string {
  const t = name.trim();
  if (t.startsWith("ห้อง ")) return "Room " + t.slice("ห้อง ".length);
  return t;
}

export function translateServerMessage(message: string, locale: Locale): string {
  if (locale !== "en" || !message || !/[\u0E00-\u0E7F]/.test(message)) return message;
  if (EN[message]) return EN[message];
  if (message.includes(" · ")) {
    const parts = message.split(" · ");
    const translated = parts.map((p) => translateServerMessage(p, locale));
    if (translated.some((p, i) => p !== parts[i])) return translated.join(" · ");
  }
  let m = message.match(/^(.+) มีคงเหลือ (\d+) (.+) ไม่พอกับที่สั่ง$/);
  if (m) return m[1] + " has only " + m[2] + " " + m[3] + " left, which is not enough for this order";
  m = message.match(/^แพ็คเกจในออเดอร์นี้ถูกใช้ไปแล้ว (\d+) คืน กรุณายกเลิกออเดอร์ที่ใช้แพ็คเกจก่อน$/);
  if (m) return "This order's package has already been used for " + m[1] + " night(s). Cancel the orders using it first";
  m = message.match(/^บันทึกแล้ว: (.+) เข้าร่วมงานนี้ด้วย$/);
  if (m) return "Saved: " + m[1] + " also joined this job";
  m = message.match(/^บันทึกแล้ว: (.+) ทำรายการเสร็จสิ้น$/);
  if (m) return "Saved: " + m[1] + " finished the job";
  m = message.match(/^นำเข้าสำเร็จ (\d+) รายการ$/);
  if (m) return "Imported " + m[1] + " items";
  m = message.match(/^แนบรูป (\d+) รายการ$/);
  if (m) return m[1] + " with images";
  m = message.match(/^ข้าม (\d+) แถวที่ข้อมูลไม่ถูกต้อง$/);
  if (m) return "skipped " + m[1] + " rows with invalid data";
  m = message.match(/^ส่งใบเสร็จไปที่ (.+) แล้ว$/);
  if (m) return "Receipt sent to " + m[1];
  m = message.match(/^บันทึกผลตรวจหลักฐานแล้ว และเพิ่ม “(.+)” เป็นชื่อใกล้เคียงของ (.+)$/);
  if (m) return "Evidence review saved, and \u201c" + m[1] + "\u201d was added as an alias of " + m[2];
  m = message.match(/^(.+?) ถูกจองแล้วในช่วงเวลาดังกล่าว \((.+)\) กรุณาเลือกห้องอื่น$/);
  if (m) return (m[1] === "ห้องนี้" ? "This room" : roomUnitEn(m[1])) + " is already booked for this period (" + translateDates(m[2]) + "). Please choose another room";
  return message;
}

/** แปลฟิลด์ error / message ของผลลัพธ์ action ตามภาษาที่ผู้ใช้เลือก */
export async function localizeActionResult<T>(result: T): Promise<T> {
  if (!result || typeof result !== "object") return result;
  const r = result as Record<string, unknown>;
  if (typeof r.error !== "string" && typeof r.message !== "string") return result;
  const locale = await getLocale();
  if (locale !== "en") return result;
  const out: Record<string, unknown> = { ...r };
  if (typeof r.error === "string") out.error = translateServerMessage(r.error, locale);
  if (typeof r.message === "string") out.message = translateServerMessage(r.message, locale);
  return out as T;
}
