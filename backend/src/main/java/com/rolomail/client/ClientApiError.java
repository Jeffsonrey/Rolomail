package com.rolomail.client;

import java.util.Map;

public record ClientApiError(String code, Map<String, String> fieldErrors) {}
