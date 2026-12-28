CXX ?= g++
CXXFLAGS ?= -std=c++20 -O2 -Wall -Wextra -Wpedantic -Werror -Iinclude -Isrc -pthread
BUILD_DIR ?= build-host

SRCS := src/PrismRuntimeDetector.cpp \
        src/PrismZoomController.cpp \
        src/PrismNativeBridge.cpp

.PHONY: test shared clean

$(BUILD_DIR):
	mkdir -p $(BUILD_DIR)

$(BUILD_DIR)/prism_native_tests: $(SRCS) tests/prism_native_tests.cpp | $(BUILD_DIR)
	$(CXX) $(CXXFLAGS) $(SRCS) tests/prism_native_tests.cpp -o $@

$(BUILD_DIR)/libprism_loader.so: $(SRCS) | $(BUILD_DIR)
	$(CXX) $(CXXFLAGS) -fPIC -shared $(SRCS) -o $@

shared: $(BUILD_DIR)/libprism_loader.so

test: $(BUILD_DIR)/prism_native_tests $(BUILD_DIR)/libprism_loader.so
	./$(BUILD_DIR)/prism_native_tests

clean:
	rm -rf $(BUILD_DIR)
