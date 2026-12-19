# syntax=docker/dockerfile:1.7
# AWS Emulator (github.com/aws/aws-emulator) for the `emulator` test suite (docs/testing-emulator.md).
# AWS publishes no image, only Linux packages; this is the Dockerfile its user guide gives
# (getting-started-docker), pinned: the base image by digest, the package by version and sha256.
# Bump EMULATOR_VERSION and EMULATOR_RPM_SHA256 together, in the Makefile as well.
FROM public.ecr.aws/amazonlinux/amazonlinux:2023.12.20261112.0-minimal@sha256:158a9044f9dc0777f098b76c8b54346f6ed4560b9a6a416dec7a5ba3bc483af4

ARG EMULATOR_VERSION
ARG EMULATOR_RPM_SHA256
ADD --checksum=sha256:${EMULATOR_RPM_SHA256} \
    https://downloads.aws.com/aws-emulator/packages/aws-emulator/LTS/aws-emulator-${EMULATOR_VERSION}-1-x86_64.rpm \
    /tmp/aws-emulator.rpm
RUN rpm -i /tmp/aws-emulator.rpm && rm /tmp/aws-emulator.rpm \
    && mkdir -p /home/emulator && chown 1000 /home/emulator

USER 1000
# Telemetry is on by default in the emulator. It is off in this image, and hack/emulator/run.sh
# passes --telemetry off on top: either alone turns it off.
ENV HOME=/home/emulator EMULATOR_BIND_ADDRESS=0.0.0.0 EMULATOR_TELEMETRY=off
ENTRYPOINT ["aws-emulator"]
