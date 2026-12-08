package com.rolomail.account;

/** An Administrator cannot deactivate their own account or change their own role, so the app is never left without one. */
final class OwnAccountException extends RuntimeException {}
