
import AfricasTalking from "africastalking";

const africasTalking = AfricasTalking({
  username: process.env.AT_USERNAME,
  apiKey: process.env.AT_API_KEY,
});

const sms = africasTalking.SMS;

export async function sendSms(phoneNumber, message) {
  if (!phoneNumber || !/^\+[1-9]\d{7,14}$/.test(phoneNumber)) {
    throw new Error("A valid international phone number is required.");
  }

  if (!message || !message.trim()) {
    throw new Error("SMS message cannot be empty.");
  }

  const options = {
    to: [phoneNumber],
    message: message.trim(),
  };

  if (process.env.AT_SENDER_ID) {
    options.senderId = process.env.AT_SENDER_ID;
  }

  try {
    const response = await sms.send(options);
    return response;
  } catch (error) {
    console.error("Africa's Talking SMS error:", error.message);
    throw new Error("Failed to send SMS notification.");
  }
}
